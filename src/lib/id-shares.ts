import "server-only";
import { randomInt } from "node:crypto";
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  lt,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { likeTerm, PAGE_SIZE } from "@/lib/admin";
import { db } from "@/lib/db";
import {
  deleteObjects,
  idSharePrefix,
  listKeys,
  presignGet,
  thumbKeyFor,
} from "@/lib/r2";
import { taipeiToday } from "@/lib/shop-days";
import {
  shareTokenSchema,
  type ShareFilter,
  type ShareTab,
} from "@/lib/validators/id-share";
import { idSharePhotos, idShares } from "@/db/schema";

const ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

/** Unguessable part of the customer's URL (62^12); the URL is the only key to the photos. */
export function newShareToken() {
  return Array.from({ length: 12 }, () => ALPHABET[randomInt(62)]).join("");
}

/** Tapped in a LINE chat it opens in the phone's own browser; see `proxy.ts`. */
export function shareUrl(token: string) {
  return `${process.env.BETTER_AUTH_URL ?? ""}/p/${token}?openExternalBrowser=1`;
}

function tabCondition(tab: ShareTab, now: Date): SQL | undefined {
  if (tab === "unopened") return isNull(idShares.lastOpenedAt);
  if (tab === "due") return lt(idShares.keepUntil, taipeiToday(now));
  return undefined;
}

function photosOf(shareIds: string[]) {
  return db
    .select()
    .from(idSharePhotos)
    .where(inArray(idSharePhotos.shareId, shareIds))
    .orderBy(asc(idSharePhotos.createdAt));
}

export async function listShares(filter: ShareFilter, now: Date) {
  const conds = [tabCondition(filter.tab, now)];
  if (filter.q) {
    const digits = filter.q.replace(/[\s-]/g, "");
    conds.push(
      or(
        ilike(idShares.customerName, likeTerm(filter.q)),
        digits ? ilike(idShares.customerPhone, likeTerm(digits)) : undefined,
      ),
    );
  }
  const where = and(...conds);
  const [rows, [{ total }]] = await Promise.all([
    db
      .select()
      .from(idShares)
      .where(where)
      .orderBy(desc(idShares.createdAt))
      .limit(PAGE_SIZE)
      .offset((filter.page - 1) * PAGE_SIZE),
    db.select({ total: count() }).from(idShares).where(where),
  ]);
  const photos = rows.length ? await photosOf(rows.map((r) => r.id)) : [];
  return {
    rows: rows.map((r) => ({
      ...r,
      photos: photos.filter((p) => p.shareId === r.id),
    })),
    total,
  };
}

export async function shareCounts(
  now: Date,
): Promise<Record<ShareTab, number>> {
  const n = (tab: ShareTab) =>
    sql<number>`count(*) filter (where ${tabCondition(tab, now)})`.mapWith(
      Number,
    );
  const [row] = await db
    .select({ all: count(), unopened: n("unopened"), due: n("due") })
    .from(idShares);
  return row;
}

/** A share with its photos and their previews, for the admin pages. */
export async function getShare(id: string) {
  const [share] = await db.select().from(idShares).where(eq(idShares.id, id));
  if (!share) return null;
  const photos = await Promise.all(
    (await photosOf([share.id])).map(async (p) => ({
      ...p,
      thumbUrl: await presignGet(thumbKeyFor(p.r2Key)),
    })),
  );
  return { ...share, photos };
}

/** The share behind a customer's link; null when unknown, deleted or still empty. */
export async function getShareByToken(token: string) {
  if (!shareTokenSchema.safeParse(token).success) return null;
  const [share] = await db
    .select()
    .from(idShares)
    .where(eq(idShares.token, token));
  if (!share) return null;
  const photos = await photosOf([share.id]);
  return photos.length ? { ...share, photos } : null;
}

/** Deletes the files, then the row; false when R2 kept some, so it can be retried. */
export async function deleteShare(id: string): Promise<boolean> {
  const failed = await deleteObjects(await listKeys(idSharePrefix(id)));
  if (failed.length) return false;
  await db.delete(idShares).where(eq(idShares.id, id));
  return true;
}
