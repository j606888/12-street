"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteShares } from "@/actions/admin-id-shares";
import { btn } from "./ui";

/** Two-step delete for one or many shares: first click asks, second deletes. */
export function DeleteSharesButton({
  shareIds,
  label,
  question,
  redirectTo,
  onDeleted,
}: {
  shareIds: string[];
  label: string;
  question: string;
  /** Where to go afterwards when the current page is the deleted share's own */
  redirectTo?: string;
  onDeleted?: () => void;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function remove() {
    startTransition(async () => {
      const res = await deleteShares({ shareIds });
      setConfirming(false);
      if (!res.ok) return setError(res.error);
      onDeleted?.();
      if (redirectTo) router.replace(redirectTo);
    });
  }

  return (
    <span className="inline-flex flex-wrap items-center justify-end gap-2 text-[13px]">
      {error && (
        <span role="alert" className="text-danger-fg">
          {error}
        </span>
      )}
      {confirming ? (
        <>
          <span className="text-danger-fg">{question}</span>
          <button
            type="button"
            onClick={remove}
            disabled={pending}
            className={`${btn.danger} bg-danger-fg border-transparent text-white hover:bg-[#8f1b16]`}
          >
            {pending ? "刪除中…" : "確定刪除"}
          </button>
          <button
            type="button"
            onClick={() => setConfirming(false)}
            disabled={pending}
            className={btn.secondary}
          >
            取消
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={() => {
            setError(null);
            setConfirming(true);
          }}
          className={btn.danger}
        >
          {label}
        </button>
      )}
    </span>
  );
}
