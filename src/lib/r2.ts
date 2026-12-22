import "server-only";
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const bucket = process.env.R2_BUCKET ?? "";

const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID ?? "",
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "",
  },
  // Default checksums add x-amz-checksum-* to presigned URLs, which the bucket CORS rejects
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
});

const UPLOAD_URL_TTL = 60 * 60; // seconds
const DOWNLOAD_URL_TTL = 60 * 60;

export function photoKey(orderId: string, photoId: string) {
  return `photos/${orderId}/${photoId}.jpg`;
}

/** The small preview stored next to a photo; lives under the same `photos/<order>/` prefix. */
export function thumbKeyFor(r2Key: string) {
  return r2Key.replace(/\/([^/]+)$/, "/thumbs/$1");
}

/** The photos' keys plus their previews', for deleting both together. */
export function withThumbs(r2Keys: string[]) {
  return [...r2Keys, ...r2Keys.map(thumbKeyFor)];
}

/**
 * 證件照 handed out through /p/<token>. Must stay outside `photos/`: the bucket's
 * lifecycle rule deletes everything there after 35 days.
 */
export function idSharePrefix(shareId: string) {
  return `id-photos/${shareId}/`;
}

export function transferProofKey(
  orderId: string,
  fileId: string,
  ext: "jpg" | "png",
) {
  return `transfer-proofs/${orderId}/${fileId}.${ext}`;
}

/** The browser must send exactly this Content-Type header when PUTting. */
export function presignPut(key: string, contentType: string) {
  return getSignedUrl(
    r2,
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      ContentType: contentType,
    }),
    { expiresIn: UPLOAD_URL_TTL },
  );
}

/** With `downloadAs` the browser saves the file under that name instead of showing it. */
export function presignGet(key: string, downloadAs?: string) {
  return getSignedUrl(
    r2,
    new GetObjectCommand({
      Bucket: bucket,
      Key: key,
      ResponseContentDisposition:
        downloadAs &&
        `attachment; filename="photo.jpg"; filename*=UTF-8''${encodeRfc5987(downloadAs)}`,
    }),
    { expiresIn: DOWNLOAD_URL_TTL },
  );
}

/** encodeURIComponent plus the characters RFC 5987 doesn't allow bare. */
function encodeRfc5987(s: string) {
  return encodeURIComponent(s).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

/** Returns the object's size in bytes, or null if it doesn't exist. */
export async function headObjectSize(key: string): Promise<number | null> {
  try {
    const res = await r2.send(
      new HeadObjectCommand({ Bucket: bucket, Key: key }),
    );
    return res.ContentLength ?? 0;
  } catch (err) {
    const status = (err as { $metadata?: { httpStatusCode?: number } })
      .$metadata?.httpStatusCode;
    if (status === 404) return null;
    throw err;
  }
}

/** Deletes in batches of 1000; returns the keys R2 failed to delete. */
export async function deleteObjects(keys: string[]): Promise<string[]> {
  const failed: string[] = [];
  for (let i = 0; i < keys.length; i += 1000) {
    const batch = keys.slice(i, i + 1000);
    const res = await r2.send(
      new DeleteObjectsCommand({
        Bucket: bucket,
        Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: true },
      }),
    );
    for (const e of res.Errors ?? []) if (e.Key) failed.push(e.Key);
  }
  return failed;
}

/** Every key under `prefix` (paginated). */
export async function listKeys(prefix: string): Promise<string[]> {
  const keys: string[] = [];
  let token: string | undefined;
  do {
    const res = await r2.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: prefix,
        ContinuationToken: token,
      }),
    );
    for (const o of res.Contents ?? []) if (o.Key) keys.push(o.Key);
    token = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (token);
  return keys;
}

/** Cloudflare R2's free storage allowance (10 GB-month). */
export const R2_FREE_BYTES = 10 * 1024 ** 3;

/** Total size and object count of the whole bucket (paginated listing). */
export async function bucketUsage(): Promise<{
  bytes: number;
  objects: number;
}> {
  let bytes = 0;
  let objects = 0;
  let token: string | undefined;
  do {
    const res = await r2.send(
      new ListObjectsV2Command({ Bucket: bucket, ContinuationToken: token }),
    );
    for (const o of res.Contents ?? []) {
      bytes += o.Size ?? 0;
      objects++;
    }
    token = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (token);
  return { bytes, objects };
}
