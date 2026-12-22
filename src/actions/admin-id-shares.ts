"use server";

import { randomUUID } from "node:crypto";
import { and, count, eq, inArray } from "drizzle-orm";
import { refresh } from "next/cache";
import type { z } from "zod";
import { db } from "@/lib/db";
import { formatFullDay, keepUntilDay, MAX_SHARE_PHOTOS } from "@/lib/id-photos";
import { deleteShare, newShareToken } from "@/lib/id-shares";
import {
  deleteObjects,
  headObjectSize,
  idSharePrefix,
  presignPut,
  thumbKeyFor,
  withThumbs,
} from "@/lib/r2";
import { getAdmin } from "@/lib/session";
import { taipeiToday } from "@/lib/shop-days";
import {
  confirmSharePhotoInput,
  deleteSharesInput,
  prepareSharePhotoInput,
  saveShareInput,
} from "@/lib/validators/id-share";
import { idSharePhotos, idShares } from "@/db/schema";

type Result<T extends object = object> =
  ({ ok: true } & T) | { ok: false; error: string };

const FORBIDDEN = { ok: false, error: "沒有權限，請重新登入" } as const;
const NO_SHARE = {
  ok: false,
  error: "找不到這筆證件照，可能已經刪除",
} as const;

function parse<S extends z.ZodType>(schema: S, input: unknown) {
  const r = schema.safeParse(input);
  if (r.success) return { data: r.data as z.output<S> };
  return { error: r.error.issues[0]?.message ?? "輸入資料有誤" };
}

const photoKey = (shareId: string, photoId: string) =>
  `${idSharePrefix(shareId)}${photoId}.jpg`;

/** Creates a share, or updates its details and stored photos. New photos follow one by one. */
export async function saveShare(
  input: unknown,
): Promise<Result<{ shareId: string }>> {
  if (!(await getAdmin())) return FORBIDDEN;
  const { data, error } = parse(saveShareInput, input);
  if (!data) return { ok: false, error };
  const { customerName, customerPhone, keepMonths } = data;

  if (!data.shareId) {
    const [share] = await db
      .insert(idShares)
      .values({
        token: newShareToken(),
        customerName,
        customerPhone,
        keepMonths,
        keepUntil: keepUntilDay(taipeiToday(new Date()), keepMonths),
      })
      .returning({ id: idShares.id });
    return { ok: true, shareId: share.id };
  }

  const [share] = await db
    .select()
    .from(idShares)
    .where(eq(idShares.id, data.shareId));
  if (!share) return NO_SHARE;
  const keepUntil = keepUntilDay(taipeiToday(share.createdAt), keepMonths);
  // The customer agreed to a page that promised the old date
  if (share.consentedAt && keepUntil < share.keepUntil)
    return {
      ok: false,
      error: `客人已經看過「至少保存到 ${formatFullDay(share.keepUntil)}」，不能改得更短`,
    };

  const ofShare = eq(idSharePhotos.shareId, share.id);
  if (data.removedPhotoIds.length) {
    const rows = await db
      .select({ id: idSharePhotos.id, r2Key: idSharePhotos.r2Key })
      .from(idSharePhotos)
      .where(and(ofShare, inArray(idSharePhotos.id, data.removedPhotoIds)));
    if (rows.length) {
      const failed = await deleteObjects(withThumbs(rows.map((r) => r.r2Key)));
      if (failed.length)
        return { ok: false, error: "有照片刪除失敗，請再試一次" };
      await db.delete(idSharePhotos).where(
        inArray(
          idSharePhotos.id,
          rows.map((r) => r.id),
        ),
      );
    }
  }
  await db.transaction(async (tx) => {
    await tx
      .update(idShares)
      .set({ customerName, customerPhone, keepMonths, keepUntil })
      .where(eq(idShares.id, share.id));
    for (const { photoId, size, note } of data.photos)
      await tx
        .update(idSharePhotos)
        .set({ size, note })
        .where(and(ofShare, eq(idSharePhotos.id, photoId)));
  });
  refresh();
  return { ok: true, shareId: share.id };
}

/** Upload URLs for one photo; nothing is stored until `confirmSharePhoto`. */
export async function prepareSharePhoto(
  input: unknown,
): Promise<
  Result<{ photoId: string; uploadUrl: string; thumbUploadUrl: string }>
> {
  if (!(await getAdmin())) return FORBIDDEN;
  const { data, error } = parse(prepareSharePhotoInput, input);
  if (!data) return { ok: false, error };

  const [share] = await db
    .select({ id: idShares.id, photos: count(idSharePhotos.id) })
    .from(idShares)
    .leftJoin(idSharePhotos, eq(idSharePhotos.shareId, idShares.id))
    .where(eq(idShares.id, data.shareId))
    .groupBy(idShares.id);
  if (!share) return NO_SHARE;
  if (share.photos >= MAX_SHARE_PHOTOS)
    return { ok: false, error: `一位客人最多放 ${MAX_SHARE_PHOTOS} 張` };

  const photoId = randomUUID();
  const key = photoKey(share.id, photoId);
  return {
    ok: true,
    photoId,
    uploadUrl: await presignPut(key, "image/jpeg"),
    thumbUploadUrl: await presignPut(thumbKeyFor(key), "image/jpeg"),
  };
}

/** Records a photo after checking that the whole file is in R2. */
export async function confirmSharePhoto(input: unknown): Promise<Result> {
  if (!(await getAdmin())) return FORBIDDEN;
  const { data, error } = parse(confirmSharePhotoInput, input);
  if (!data) return { ok: false, error };

  const [share] = await db
    .select({ id: idShares.id })
    .from(idShares)
    .where(eq(idShares.id, data.shareId));
  if (!share) return NO_SHARE;
  const r2Key = photoKey(share.id, data.photoId);
  if ((await headObjectSize(r2Key)) !== data.sizeBytes)
    return { ok: false, error: "照片沒有傳完整，請再試一次" };

  await db
    .insert(idSharePhotos)
    .values({
      id: data.photoId,
      shareId: share.id,
      r2Key,
      fileName: data.fileName,
      sizeBytes: data.sizeBytes,
      size: data.size,
      note: data.note,
    })
    .onConflictDoNothing();
  refresh();
  return { ok: true };
}

/** Deletes shares for good: photos, link and the record itself. */
export async function deleteShares(
  input: unknown,
): Promise<Result<{ deleted: number }>> {
  if (!(await getAdmin())) return FORBIDDEN;
  const { data, error } = parse(deleteSharesInput, input);
  if (!data) return { ok: false, error };

  let failed = 0;
  for (const id of data.shareIds) if (!(await deleteShare(id))) failed++;
  refresh();
  if (failed)
    return {
      ok: false,
      error: `有 ${failed} 位客人的照片刪除失敗，請再試一次`,
    };
  return { ok: true, deleted: data.shareIds.length };
}
