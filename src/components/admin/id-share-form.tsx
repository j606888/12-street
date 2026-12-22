"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  confirmSharePhoto,
  prepareSharePhoto,
  saveShare,
} from "@/actions/admin-id-shares";
import {
  checkPhotoFile,
  createLimiter,
  makeThumbnail,
  putFile,
  sniffPhoto,
  toJpeg,
} from "@/components/order/upload-utils";
import { formatBytes } from "@/lib/format";
import {
  DEFAULT_KEEP_MONTHS,
  formatFullDay,
  ID_PHOTO_SIZES,
  KEEP_MONTHS,
  keepUntilDay,
  MAX_SHARE_PHOTOS,
  type IdPhotoSize,
} from "@/lib/id-photos";
import type { DayKey } from "@/lib/shop-days";
import { stripPhotoDates } from "./strip-photo-dates";
import { btn, field } from "./ui";

export type ShareFormInitial = {
  shareId: string;
  customerName: string;
  customerPhone: string;
  keepMonths: number;
  photos: {
    photoId: string;
    fileName: string;
    sizeBytes: number;
    size: IdPhotoSize;
    note: string;
    thumbUrl: string;
  }[];
};

type Item = {
  key: string;
  fileName: string;
  sizeBytes: number;
  size: IdPhotoSize | null;
  note: string;
  previewUrl: string | null;
  /** Set once the photo is stored */
  photoId?: string;
  /** Ready to upload */
  upload?: { file: File; thumb: Blob };
  progress?: number;
  error?: string;
};

// A full-size decode takes ~100 MB on a phone, so read photos one at a time
const decodeSlot = createLimiter(1);

/** New share, or changes to one. Starts fresh on every visit (Next keeps hidden pages' state). */
export function IdShareForm(props: {
  initial?: ShareFormInitial;
  /** Taipei day the promise is counted from: the creation day */
  from: DayKey;
}) {
  return <Form key={useRouter().bfcacheId} {...props} />;
}

function Form({ initial, from }: { initial?: ShareFormInitial; from: DayKey }) {
  const router = useRouter();
  // Known after the first save, so a retry updates the same share
  const shareId = useRef(initial?.shareId);
  const removedIds = useRef<string[]>([]);
  const nextKey = useRef(0);
  const [name, setName] = useState(initial?.customerName ?? "");
  const [phone, setPhone] = useState(initial?.customerPhone ?? "");
  const [months, setMonths] = useState<number>(
    initial?.keepMonths ?? DEFAULT_KEEP_MONTHS,
  );
  const [items, setItems] = useState<Item[]>(
    () =>
      initial?.photos.map(({ thumbUrl, ...p }) => ({
        ...p,
        key: p.photoId,
        previewUrl: thumbUrl,
      })) ?? [],
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  // Leaving mid-upload would lose the photos still on their way
  useEffect(() => {
    if (!saving) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saving]);

  const patch = (key: string, change: Partial<Item>) =>
    setItems((list) =>
      list.map((i) => (i.key === key ? { ...i, ...change } : i)),
    );

  function addFiles(files: File[]) {
    if (saving || !files.length) return;
    setError(null);
    const room = MAX_SHARE_PHOTOS - items.length;
    if (files.length > room) setError(`一位客人最多放 ${MAX_SHARE_PHOTOS} 張`);
    for (const file of files.slice(0, Math.max(0, room))) {
      const key = `new-${nextKey.current++}`;
      const problem = checkPhotoFile(file) ?? undefined;
      setItems((list) => [
        ...list,
        {
          key,
          fileName: file.name,
          sizeBytes: file.size,
          size: null,
          note: "",
          previewUrl: null,
          error: problem,
        },
      ]);
      if (!problem) void decodeSlot(() => read(key, file));
    }
  }

  async function read(key: string, file: File) {
    try {
      const converted = await toJpeg(file, await sniffPhoto(file));
      if ("error" in converted) return patch(key, { error: converted.error });
      const jpeg = await stripPhotoDates(converted);
      const thumb = await makeThumbnail(jpeg);
      if (!thumb) return patch(key, { error: "讀不出照片內容，請換一張。" });
      patch(key, {
        fileName: jpeg.name,
        sizeBytes: jpeg.size,
        previewUrl: URL.createObjectURL(thumb),
        upload: { file: jpeg, thumb },
      });
    } catch {
      patch(key, { error: "讀取檔案失敗，請移除後再加一次。" });
    }
  }

  function remove(item: Item) {
    if (item.photoId) removedIds.current.push(item.photoId);
    if (item.upload && item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    setItems((list) => list.filter((i) => i.key !== item.key));
  }

  function problem() {
    if (!name.trim()) return "請輸入客人姓名";
    if (!items.length) return "請至少放一張照片";
    if (items.some((i) => !i.photoId && !i.upload))
      return items.some((i) => i.error && !i.upload)
        ? "有照片讀不出來，請先移除"
        : "照片還在讀取，請等一下";
    if (items.some((i) => !i.size)) return "每張照片都要選尺寸";
    return null;
  }

  async function uploadItem(id: string, item: Item) {
    const { file, thumb } = item.upload!;
    patch(item.key, { progress: 0, error: undefined });
    try {
      const target = await prepareSharePhoto({ shareId: id });
      if (!target.ok) throw new Error(target.error);
      await putFile(target.thumbUploadUrl, thumb, "image/jpeg", () => {})
        .promise;
      await putFile(target.uploadUrl, file, "image/jpeg", (progress) =>
        patch(item.key, { progress }),
      ).promise;
      const done = await confirmSharePhoto({
        shareId: id,
        photoId: target.photoId,
        fileName: item.fileName,
        sizeBytes: file.size,
        size: item.size,
        note: item.note,
      });
      if (!done.ok) throw new Error(done.error);
      patch(item.key, {
        photoId: target.photoId,
        upload: undefined,
        progress: undefined,
      });
      return true;
    } catch (err) {
      patch(item.key, {
        progress: undefined,
        error: (err as Error).message || "上傳失敗",
      });
      return false;
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const issue = problem();
    setError(issue);
    if (issue) return;
    setSaving(true);
    try {
      const saved = await saveShare({
        shareId: shareId.current,
        customerName: name,
        customerPhone: phone,
        keepMonths: months,
        photos: items.flatMap(({ photoId, size, note }) =>
          photoId ? [{ photoId, size, note }] : [],
        ),
        removedPhotoIds: removedIds.current,
      });
      if (!saved.ok) return setError(saved.error);
      shareId.current = saved.shareId;
      removedIds.current = [];

      let failed = 0;
      for (const item of items)
        if (item.upload && !(await uploadItem(saved.shareId, item))) failed++;
      if (failed)
        return setError(`有 ${failed} 張沒傳上去，再按一次會只重傳這幾張`);
      router.push(
        `/admin/id-photos/${saved.shareId}${initial ? "" : "?created=1"}`,
      );
    } catch {
      setError("連線中斷，請再試一次");
    } finally {
      setSaving(false);
    }
  }

  const section = "border-admin-line rounded-xl border bg-white p-5";
  const label = "mb-1.5 block text-[13.5px] font-semibold";

  return (
    <form onSubmit={save} className="grid grid-cols-1 gap-5" noValidate>
      <fieldset disabled={saving} className="contents">
        <section className={section}>
          <h2 className="mb-3.5 text-base font-semibold">1　這是誰的照片</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label>
              <span className={label}>客人姓名</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={50}
                autoComplete="off"
                className={`${field} w-full`}
              />
            </label>
            <label>
              <span className={label}>
                手機
                <span className="text-ink-3 ml-2 text-xs font-normal">
                  選填
                </span>
              </span>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                maxLength={20}
                autoComplete="off"
                className={`${field} w-full`}
              />
            </label>
          </div>
          <p className="text-ink-3 mt-2.5 text-xs">
            手機只給店裡之後找資料用，客人那一頁不會顯示。
          </p>
        </section>

        <section className={section}>
          <h2 className="mb-3.5 text-base font-semibold">
            2　放照片，標上尺寸
          </h2>
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              addFiles([...e.dataTransfer.files]);
            }}
            className={`focus-within:border-accent block cursor-pointer rounded-xl border-2 border-dashed p-5.5 text-center ${
              dragging
                ? "border-accent bg-accent-soft"
                : "bg-admin-hover border-[#c3c8d0]"
            }`}
          >
            <span className="block text-[15px] font-semibold">
              點這裡選照片，或把檔案拖進來
            </span>
            <span className="text-ink-3 mt-1 block text-[13px]">
              JPG、PNG、HEIC 都可以，一次可以選很多張
            </span>
            <input
              type="file"
              multiple
              accept="image/*,.heic,.heif"
              onChange={(e) => {
                addFiles([...(e.target.files ?? [])]);
                e.target.value = ""; // picking the same file again must fire
              }}
              className="sr-only"
            />
          </label>

          {items.length > 0 && (
            <ul className="mt-4">
              {items.map((item) => (
                <li
                  key={item.key}
                  className="border-admin-line-soft flex flex-wrap gap-4 border-t py-4 last:pb-0"
                >
                  <div className="border-admin-line bg-admin-chip grid h-24 w-18 shrink-0 place-items-center overflow-hidden rounded border">
                    {item.previewUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.previewUrl}
                        alt=""
                        className="size-full object-contain"
                      />
                    ) : (
                      <span className="text-ink-4 text-xs">
                        {item.error ? "無法顯示" : "讀取中…"}
                      </span>
                    )}
                  </div>
                  <div className="grid min-w-0 flex-[1_1_320px] gap-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="truncate font-semibold">
                        {item.fileName}
                      </span>
                      <span className="text-ink-3 shrink-0 text-xs">
                        {item.progress !== undefined
                          ? `上傳中 ${Math.round(item.progress * 100)}%`
                          : formatBytes(item.sizeBytes)}
                      </span>
                      <button
                        type="button"
                        onClick={() => remove(item)}
                        aria-label={`移除 ${item.fileName}`}
                        className="text-danger-fg ml-auto shrink-0 p-1.5 text-[13px] hover:underline disabled:opacity-50"
                      >
                        移除
                      </button>
                    </div>
                    <div
                      role="group"
                      aria-label={`${item.fileName} 的尺寸`}
                      className="flex flex-wrap gap-1.5"
                    >
                      {ID_PHOTO_SIZES.map((s) => (
                        <button
                          key={s.code}
                          type="button"
                          aria-pressed={item.size === s.code}
                          onClick={() => patch(item.key, { size: s.code })}
                          className={`h-9 rounded-lg border px-3 text-[13.5px] ${
                            item.size === s.code
                              ? "border-accent bg-accent-soft text-accent-dark font-semibold"
                              : "border-admin-field text-ink-2 hover:bg-admin-hover bg-white"
                          }`}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                    <input
                      value={item.note}
                      onChange={(e) =>
                        patch(item.key, { note: e.target.value })
                      }
                      maxLength={50}
                      aria-label={`${item.fileName} 的備註`}
                      placeholder={
                        item.size === "other"
                          ? "寫一下是什麼尺寸，客人會看到"
                          : "備註（選填，客人會看到），例如：護照用"
                      }
                      className={`${field} w-full`}
                    />
                    {item.error && (
                      <p role="alert" className="text-danger-fg text-[13px]">
                        {item.error}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={section}>
          <h2 className="mb-3.5 text-base font-semibold">
            3　跟客人保證保存多久
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {KEEP_MONTHS.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={months === m}
                onClick={() => setMonths(m)}
                className={`h-9.5 rounded-lg border px-4 ${
                  months === m
                    ? "border-ink bg-ink font-semibold text-white"
                    : "border-admin-field text-ink-2 hover:bg-admin-hover bg-white"
                }`}
              >
                {m} 個月
              </button>
            ))}
            <span className="text-ink-3 ml-2">
              保證保存到 {formatFullDay(keepUntilDay(from, months))}
            </span>
          </div>
          <p className="text-ink-3 mt-3 text-[13px] leading-relaxed">
            客人那一頁會寫「至少保存到{" "}
            {formatFullDay(keepUntilDay(from, months))}
            」。到期不會自動刪，只會在列表提醒你可以刪了。
          </p>
        </section>
      </fieldset>

      <div className="flex flex-wrap items-center justify-end gap-2.5">
        {error && (
          <p role="alert" className="text-danger-fg flex-1 text-[13px]">
            {error}
          </p>
        )}
        <Link
          href={
            initial ? `/admin/id-photos/${initial.shareId}` : "/admin/id-photos"
          }
          className={`${btn.secondary} h-10`}
        >
          取消
        </Link>
        <button type="submit" disabled={saving} className={btn.main}>
          {saving ? "上傳中，請不要關掉…" : initial ? "儲存" : "建立分享連結"}
        </button>
      </div>
    </form>
  );
}
