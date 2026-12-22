"use server";

// Called from the customer's page /p/<token>. There is no login: knowing the
// token is the authorization, and photos only come out after 我同意.

import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { downloadName, idPhotoCaption } from "@/lib/id-photos";
import { getShareByToken } from "@/lib/id-shares";
import { presignGet } from "@/lib/r2";
import { getAdmin } from "@/lib/session";
import {
  downloadSharePhotoInput,
  shareTokenInput,
} from "@/lib/validators/id-share";
import { idShares } from "@/db/schema";

type Result<T extends object = object> =
  ({ ok: true } & T) | { ok: false; error: string };

const GONE = {
  ok: false,
  error: "這個連結已經失效，請跟店家聯絡",
} as const;

/**
 * Notes that the customer opened the link. Called by the page's script rather
 * than while rendering, because LINE fetches the page for its link preview as
 * soon as the shop pastes the URL. The shop's own visits don't count.
 */
export async function recordShareOpened(input: unknown): Promise<void> {
  const { data } = shareTokenInput.safeParse(input);
  if (!data || (await getAdmin())) return;
  await db
    .update(idShares)
    .set({ lastOpenedAt: new Date() })
    .where(eq(idShares.token, data.token));
}

export type SharedPhoto = {
  id: string;
  title: string;
  note: string | null;
  url: string;
};

/** 我同意: hands over the photos. Nothing is remembered, so every visit asks again. */
export async function agreeToShare(
  input: unknown,
): Promise<Result<{ photos: SharedPhoto[] }>> {
  const { data } = shareTokenInput.safeParse(input);
  const share = data && (await getShareByToken(data.token));
  if (!share) return GONE;
  // Keep the first time they agreed; the shop looking around isn't consent
  if (!share.consentedAt && !(await getAdmin()))
    await db
      .update(idShares)
      .set({ consentedAt: new Date() })
      .where(and(eq(idShares.id, share.id), isNull(idShares.consentedAt)));
  return {
    ok: true,
    photos: await Promise.all(
      share.photos.map(async (p) => ({
        id: p.id,
        ...idPhotoCaption(p),
        url: await presignGet(p.r2Key),
      })),
    ),
  };
}

/** A fresh link that saves the photo as a file. */
export async function downloadSharePhoto(
  input: unknown,
): Promise<Result<{ url: string; fileName: string }>> {
  const { data } = downloadSharePhotoInput.safeParse(input);
  const share = data && (await getShareByToken(data.token));
  const photo = share?.photos.find((p) => p.id === data?.photoId);
  if (!share || !photo) return GONE;
  if (!share.consentedAt && !(await getAdmin()))
    return { ok: false, error: "請先重新整理頁面並按「我同意」" };
  const fileName = downloadName(share.customerName, photo);
  return { ok: true, url: await presignGet(photo.r2Key, fileName), fileName };
}
