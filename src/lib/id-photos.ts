// 證件照分享: sizes, the kept-until promise and how photos are worded.
// Shared by the admin form, the server and the customer's page.

import { taipeiToday, type DayKey } from "./shop-days";

export const ID_PHOTO_SIZES = [
  { code: "1in", label: "一吋" },
  { code: "2in", label: "一般兩吋" },
  { code: "2in-big", label: "大頭兩吋" },
  { code: "5x5", label: "5×5 公分" },
  { code: "other", label: "其他" },
] as const;
export type IdPhotoSize = (typeof ID_PHOTO_SIZES)[number]["code"];
export const ID_PHOTO_SIZE_CODES = ID_PHOTO_SIZES.map((s) => s.code) as [
  IdPhotoSize,
  ...IdPhotoSize[],
];

export const KEEP_MONTHS = [3, 6, 12] as const;
export type KeepMonths = (typeof KEEP_MONTHS)[number];
export const DEFAULT_KEEP_MONTHS: KeepMonths = 12;

export const MAX_SHARE_PHOTOS = 20;

export function idPhotoSizeLabel(code: string) {
  return ID_PHOTO_SIZES.find((s) => s.code === code)?.label ?? code;
}

/** What the customer reads under a photo; for 其他 the note says more than the size. */
export function idPhotoCaption(photo: { size: string; note: string | null }) {
  if (photo.size === "other")
    return { title: photo.note || "證件照", note: null };
  return { title: idPhotoSizeLabel(photo.size), note: photo.note };
}

/** Same day of the month `months` later, or that month's last day (11/30 + 3 → 2/28). */
export function keepUntilDay(from: DayKey, months: number): DayKey {
  const [y, m, d] = from.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, lastDay)))
    .toISOString()
    .slice(0, 10);
}

/** Days from `today` until `day`; negative once it has passed. */
export function daysLeft(day: DayKey, today: DayKey) {
  return Math.round((Date.parse(day) - Date.parse(today)) / 86_400_000);
}

/** "2027/12/20" */
export const formatFullDay = (day: DayKey) => day.replaceAll("-", "/");

/** "0912345678" → "0912-345-678" */
export const formatPhone = (phone: string) =>
  phone.replace(/^(\d{4})(\d{3})(\d{3})$/, "$1-$2-$3");

/** The promise covers `keepUntil` itself, so it's due from the day after. */
export const isDue = (keepUntil: DayKey, now: Date) =>
  keepUntil < taipeiToday(now);

/** Name of a downloaded photo: "王小明_大頭兩吋.jpg". */
export function downloadName(
  customerName: string,
  photo: { size: string; note: string | null },
) {
  const { title } = idPhotoCaption(photo);
  return `${customerName}_${title}.jpg`.replace(/[\\/:*?"<>|\p{Cc}]/gu, "_");
}
