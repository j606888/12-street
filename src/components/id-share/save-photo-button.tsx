"use client";

import { useRef, useState } from "react";
import { downloadSharePhoto } from "@/actions/id-share";
import { DownloadIcon } from "@/components/icons";

/** iPhones and iPads (which call themselves Macs): downloads land in 檔案, not 照片. */
function isIos() {
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1)
  );
}

/**
 * Saves the original. iOS opens the share sheet, whose 儲存影像 puts it in the
 * Photos app; everywhere else (or without a share sheet) it downloads.
 */
export function SavePhotoButton({
  token,
  photoId,
}: {
  token: string;
  photoId: string;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // Fetched already, but iOS wanted a fresh tap before showing the sheet
  const ready = useRef<File | null>(null);

  async function share(file: File) {
    try {
      await navigator.share({ files: [file] });
      ready.current = null;
    } catch (err) {
      if ((err as Error).name === "AbortError") return; // closed the sheet
      ready.current = file;
      setMessage("照片準備好了，請再按一次");
    }
  }

  async function save() {
    setMessage(null);
    if (ready.current) return share(ready.current);
    setBusy(true);
    try {
      const res = await downloadSharePhoto({ token, photoId });
      if (!res.ok) return setMessage(res.error);
      if (isIos()) {
        const blob = await fetch(res.url).then((r) => (r.ok ? r.blob() : null));
        const file =
          blob && new File([blob], res.fileName, { type: "image/jpeg" });
        if (file && navigator.canShare?.({ files: [file] }))
          return await share(file);
      }
      // Sent as an attachment, so the page stays where it is
      location.href = res.url;
    } catch {
      setMessage("沒有存成功，請再按一次，或長按上面的照片來儲存");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid w-full gap-2">
      <button
        type="button"
        onClick={save}
        disabled={busy}
        className="border-brand text-brand-dark hover:bg-brand-tint bg-card flex h-13.5 items-center justify-center gap-2 rounded-[14px] border-2 text-[17px] font-bold disabled:opacity-60"
      >
        <DownloadIcon className="size-5" />
        {busy ? "準備中…" : "儲存這張照片"}
      </button>
      <p
        role="status"
        className="text-muted text-center text-[15px] empty:hidden"
      >
        {message}
      </p>
    </div>
  );
}
