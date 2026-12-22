import { z } from "zod";
import {
  ID_PHOTO_SIZE_CODES,
  KEEP_MONTHS,
  MAX_SHARE_PHOTOS,
} from "@/lib/id-photos";
import { MAX_PHOTO_BYTES, phoneSchema } from "./order";

/** List tabs: every share, not opened yet, past the promised date. */
export const SHARE_TABS = ["all", "unopened", "due"] as const;
export type ShareTab = (typeof SHARE_TABS)[number];

export const shareFilterInput = z.object({
  tab: z.enum(SHARE_TABS).catch("all"),
  q: z.string().trim().max(50).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});
export type ShareFilter = z.output<typeof shareFilterInput>;

const shareId = z.uuid();
const photoId = z.uuid();

const photoDetails = {
  size: z.enum(ID_PHOTO_SIZE_CODES, "請選尺寸"),
  // Blank means no note
  note: z
    .string()
    .trim()
    .max(50, "備註最多 50 個字")
    .transform((s) => s || null),
};

export const saveShareInput = z.object({
  /** Missing for a new share */
  shareId: shareId.optional(),
  customerName: z
    .string()
    .trim()
    .min(1, "請輸入客人姓名")
    .max(50, "姓名最多 50 個字"),
  customerPhone: z.union([
    z
      .string()
      .trim()
      .length(0)
      .transform(() => null),
    phoneSchema,
  ]),
  keepMonths: z.literal([...KEEP_MONTHS]),
  /** Photos already stored whose size or note may have changed */
  photos: z.array(z.object({ photoId, ...photoDetails })).max(MAX_SHARE_PHOTOS),
  removedPhotoIds: z.array(photoId).max(MAX_SHARE_PHOTOS * 5),
});

const sizeBytes = z.int().positive().max(MAX_PHOTO_BYTES);

export const prepareSharePhotoInput = z.object({ shareId });
export const confirmSharePhotoInput = z.object({
  shareId,
  photoId,
  fileName: z.string().trim().min(1).max(255),
  sizeBytes,
  ...photoDetails,
});
export const deleteSharesInput = z.object({
  shareIds: z.array(shareId).min(1).max(100),
});

/** 12 characters of the alphabet in `newShareToken`. */
export const shareTokenSchema = z.string().regex(/^[A-Za-z0-9]{12}$/);
export const shareTokenInput = z.object({ token: shareTokenSchema });
export const downloadSharePhotoInput = z.object({
  token: shareTokenSchema,
  photoId,
});
