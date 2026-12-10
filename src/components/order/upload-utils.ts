// Browser-only helpers for direct-to-R2 uploads.
import { MAX_PHOTO_BYTES } from "@/lib/validators/order";
import {
  convertToJpeg,
  detectPhotoFormat,
  type PhotoFormat,
} from "./convert-photo";

const PHOTO_EXTENSIONS = /\.(jpe?g|heic|heif|png|webp)$/;

/** Quick check on name/type before reading the file. Returns an error message or null. */
export function checkPhotoFile(file: File): string | null {
  const name = file.name.toLowerCase();
  if (!PHOTO_EXTENSIONS.test(name) && !file.type.startsWith("image/")) {
    return "不是照片檔，可以傳 JPG、HEIC、PNG。";
  }
  if (file.size === 0) return "是空檔案。";
  if (file.size > MAX_PHOTO_BYTES) return "超過 50 MB。";
  return null;
}

/** Sniffs the real format; anything but JPEG has to be converted before upload. */
export async function sniffPhoto(file: File): Promise<PhotoFormat> {
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  return detectPhotoFormat(head);
}

/** The file to upload: JPEGs as they are, everything else converted. */
export async function toJpeg(
  file: File,
  format: PhotoFormat,
): Promise<File | { error: string }> {
  if (format === "unknown") {
    return { error: "讀不出照片內容，可以傳 JPG、HEIC、PNG。" };
  }
  if (format === "jpeg") return file;
  let jpeg: File;
  try {
    jpeg = await convertToJpeg(file, format);
  } catch {
    return { error: "這張照片轉成 JPG 失敗，請換一張或先轉成 JPG 再傳。" };
  }
  if (jpeg.size > MAX_PHOTO_BYTES) return { error: "轉成 JPG 後超過 50 MB。" };
  return jpeg;
}

export async function sha256Hex(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    await file.arrayBuffer(),
  );
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

export class UploadError extends Error {
  constructor(
    message: string,
    readonly network: boolean,
  ) {
    super(message);
  }
}

/** PUT with progress via XHR (fetch has no upload progress). Only Content-Type is sent (bucket CORS). */
export function putFile(
  url: string,
  file: Blob,
  contentType: string,
  onProgress: (fraction: number) => void,
): { promise: Promise<void>; abort: () => void } {
  const xhr = new XMLHttpRequest();
  const promise = new Promise<void>((resolve, reject) => {
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new UploadError(`上傳失敗（${xhr.status}）`, false));
    };
    xhr.onerror = () => reject(new UploadError("網路中斷，上傳失敗", true));
    xhr.ontimeout = () => reject(new UploadError("上傳逾時", true));
    xhr.onabort = () => reject(new UploadError("已取消", false));
    xhr.send(file);
  });
  return { promise, abort: () => xhr.abort() };
}

/** Runs the tasks passed to it with at most `limit` in flight, in call order. */
export function createLimiter(limit: number) {
  let active = 0;
  const waiting: (() => void)[] = [];
  return async function run<T>(task: () => Promise<T>): Promise<T> {
    if (active >= limit) await new Promise<void>((r) => waiting.push(r));
    active++;
    try {
      return await task();
    } finally {
      active--;
      waiting.shift()?.();
    }
  };
}

const THUMB_WIDTH = 480;

/**
 * A small JPEG preview of a photo. The grid shows these instead of the
 * originals: a phone decodes every visible original in full (~100 MB each)
 * and the browser gets killed after a handful. Run one at a time.
 * Returns null when the browser can't decode the file.
 */
export async function makeThumbnail(file: Blob): Promise<Blob | null> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, {
      resizeWidth: THUMB_WIDTH,
      resizeQuality: "medium",
    });
  } catch {
    try {
      bitmap = await createImageBitmap(file); // no resize options: scale on the canvas
    } catch {
      return null;
    }
  }
  const canvas = document.createElement("canvas");
  try {
    const scale = Math.min(1, THUMB_WIDTH / bitmap.width);
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.8),
    );
  } catch {
    return null;
  } finally {
    // Free the pixel buffers right away; iOS kills tabs that hold too many
    canvas.width = canvas.height = 0;
    bitmap.close();
  }
}
