"use client";

import { useState } from "react";
import Link from "next/link";
import { CopyButton } from "./copy-button";
import { DeleteSharesButton } from "./delete-shares-button";
import { ShareStatePill } from "./share-state-pill";
import { btn, PILL, td, th } from "./ui";

export type ShareRow = {
  id: string;
  url: string;
  name: string;
  phone: string | null;
  photos: string[];
  /** When the customer last opened the link; null if never */
  lastOpened: string | null;
  created: string;
  keepUntil: string;
  /** Negative once the promised date has passed */
  daysLeft: number;
};

/** The share list; rows can be ticked and deleted together. */
export function IdShareTable({ rows }: { rows: ShareRow[] }) {
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  // Rows deleted or filtered away since they were ticked don't count
  const selected = rows.filter((r) => ticked.has(r.id));
  const due = rows.filter((r) => r.daysLeft < 0);
  const photoCount = selected.reduce((n, r) => n + r.photos.length, 0);

  function toggle(id: string) {
    const next = new Set(ticked);
    if (!next.delete(id)) next.add(id);
    setTicked(next);
  }

  return (
    <>
      {selected.length > 0 && (
        <div className="border-admin-line bg-accent-soft flex flex-wrap items-center gap-3 border-b px-5 py-3">
          <span className="text-accent-dark font-semibold">
            已選 {selected.length} 位客人，共 {photoCount} 張照片
          </span>
          {due.length > 0 && (
            <button
              type="button"
              onClick={() => setTicked(new Set(due.map((r) => r.id)))}
              className={btn.secondary}
            >
              全選「可以刪了」的
            </button>
          )}
          <button
            type="button"
            onClick={() => setTicked(new Set())}
            className={btn.secondary}
          >
            取消選取
          </button>
          <span className="ml-auto">
            <DeleteSharesButton
              // A different selection starts over at the first step
              key={selected.map((r) => r.id).join()}
              shareIds={selected.map((r) => r.id)}
              label="刪除選取的照片"
              question={`確定要刪除這 ${selected.length} 位客人的照片和連結嗎？刪除後無法復原。`}
              onDeleted={() => setTicked(new Set())}
            />
          </span>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-[13px]">
          <thead className="bg-[#fafbfc]">
            <tr>
              <th className={`${th} w-12`}>
                <input
                  type="checkbox"
                  aria-label="全選這一頁"
                  checked={selected.length === rows.length}
                  onChange={(e) =>
                    setTicked(
                      new Set(e.target.checked ? rows.map((r) => r.id) : []),
                    )
                  }
                  className="accent-accent block size-5"
                />
              </th>
              <th className={th}>客人</th>
              <th className={th}>照片</th>
              <th className={th}>客人狀態</th>
              <th className={th}>保證保存到</th>
              <th className={th}>給客人</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.id}
                className={`border-admin-line-soft border-t ${
                  r.daysLeft < 0 ? "bg-[#fffaf0]" : "hover:bg-admin-hover"
                }`}
              >
                <td className={`${td} align-middle`}>
                  <input
                    type="checkbox"
                    aria-label={`選取 ${r.name}`}
                    checked={ticked.has(r.id)}
                    onChange={() => toggle(r.id)}
                    className="accent-accent block size-5"
                  />
                </td>
                <td className={`${td} align-middle`}>
                  <Link
                    href={`/admin/id-photos/${r.id}`}
                    className="hover:text-accent text-[15px] font-semibold hover:underline"
                  >
                    {r.name}
                  </Link>
                  <div className="text-ink-3 mt-0.5">
                    {r.phone ?? "沒留電話"}
                  </div>
                </td>
                <td className={`${td} align-middle`}>
                  <div className="flex max-w-60 flex-wrap gap-1.5">
                    {r.photos.length ? (
                      r.photos.map((label, i) => (
                        <span
                          key={i}
                          className="bg-admin-chip text-ink-2 rounded-md px-2 py-0.5"
                        >
                          {label}
                        </span>
                      ))
                    ) : (
                      <span className="text-danger-fg">照片沒傳完</span>
                    )}
                  </div>
                </td>
                <td className={`${td} align-middle`}>
                  <ShareStatePill opened={!!r.lastOpened} />
                  <div className="text-ink-3 mt-1 text-xs">
                    {r.lastOpened
                      ? `最後打開 ${r.lastOpened}`
                      : `${r.created} 建立`}
                  </div>
                </td>
                <td className={`${td} align-middle tabular-nums`}>
                  <div className="text-sm">{r.keepUntil}</div>
                  <div className="text-ink-3 mt-1 text-xs">
                    {r.daysLeft < 0 ? (
                      <span
                        className={`${PILL} bg-warn-bg text-warn-fg font-semibold`}
                      >
                        已過 {-r.daysLeft} 天，可以刪了
                      </span>
                    ) : r.daysLeft === 0 ? (
                      "到今天為止"
                    ) : (
                      `還有 ${r.daysLeft} 天`
                    )}
                  </div>
                </td>
                <td className={`${td} align-middle`}>
                  <div className="flex gap-2">
                    {r.photos.length > 0 && (
                      <CopyButton
                        text={r.url}
                        label="複製網址"
                        className={btn.secondary}
                      />
                    )}
                    <Link
                      href={`/admin/id-photos/${r.id}`}
                      className={btn.secondary}
                    >
                      {r.photos.length ? "QR code" : "補照片"}
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
