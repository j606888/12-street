"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { agreeToShare, type SharedPhoto } from "@/actions/id-share";
import { CheckIcon } from "@/components/icons";

/**
 * 使用同意說明 over the blurred page. It can't be dismissed: the photos aren't
 * on the page at all until the customer agrees and the server hands them over.
 */
export function ConsentDialog({
  token,
  keepUntil,
  onAgreed,
}: {
  token: string;
  keepUntil: string;
  onAgreed: (photos: SharedPhoto[]) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  function agree() {
    setError(null);
    startTransition(async () => {
      try {
        const res = await agreeToShare({ token });
        if (res.ok) onAgreed(res.photos);
        else setError(res.error);
      } catch {
        setError("連線中斷，請再按一次");
      }
    });
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="consent-title"
      onCancel={(e) => e.preventDefault()}
      // Esc pressed twice closes it no matter what
      onClose={() => dialog.current?.showModal()}
      className="bg-card text-foreground backdrop:bg-foreground/45 mx-auto mt-auto mb-0 w-full max-w-md rounded-t-3xl p-0 sm:my-auto sm:rounded-3xl"
    >
      <div className="grid gap-4.5 px-5 pt-6.5 pb-7">
        <h2 id="consent-title" className="text-[22px] font-bold">
          使用同意說明
        </h2>
        <ul className="grid gap-3 text-base leading-relaxed">
          {[
            "我同意十二街影像生活館上傳並保存我的證件照，讓我自己下載使用。",
            `照片至少保存到 ${keepUntil}，請在這之前下載存好，之後店家可能會刪除。`,
            "這個網址請不要轉給別人，有網址的人都看得到照片。",
          ].map((line) => (
            <li key={line} className="flex gap-2.5">
              <CheckIcon className="text-brand mt-0.5 size-5 shrink-0" />
              {line}
            </li>
          ))}
        </ul>
        {error && (
          <p role="alert" className="text-danger-fg text-base">
            {error}
          </p>
        )}
        <button
          type="button"
          onClick={agree}
          disabled={pending}
          className="bg-brand hover:bg-brand-dark h-13.5 rounded-[14px] text-lg font-bold text-white disabled:opacity-60"
        >
          {pending ? "開啟中…" : "我同意，看照片"}
        </button>
        <p className="text-muted text-center text-[15px]">
          不同意的話，直接關掉這一頁就可以了。
        </p>
      </div>
    </dialog>
  );
}
