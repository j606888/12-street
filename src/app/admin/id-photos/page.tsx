import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { IdShareTable } from "@/components/admin/id-share-table";
import { Pagination } from "@/components/admin/pagination";
import {
  btn,
  Card,
  EmptyState,
  field,
  PageHeader,
} from "@/components/admin/ui";
import { PlusIcon, SearchIcon } from "@/components/icons";
import { formatTaipeiTime } from "@/lib/format";
import {
  daysLeft,
  formatFullDay,
  formatPhone,
  idPhotoSizeLabel,
} from "@/lib/id-photos";
import { listShares, shareCounts, shareUrl } from "@/lib/id-shares";
import { requireAdmin } from "@/lib/session";
import { taipeiToday } from "@/lib/shop-days";
import { firstParam } from "@/lib/validators/admin";
import {
  shareFilterInput,
  type ShareFilter,
  type ShareTab,
} from "@/lib/validators/id-share";

export const metadata: Metadata = { title: "證件照分享｜後台" };

const TABS = [
  { key: "all", label: "全部" },
  { key: "unopened", label: "尚未開啟" },
  { key: "due", label: "可以刪了" },
] as const;

export default function IdPhotosPage({
  searchParams,
}: PageProps<"/admin/id-photos">) {
  return (
    <main className="grid grid-cols-1 gap-5">
      <PageHeader
        title="證件照分享"
        description="把拍好的證件照上傳，產生網址和 QR code 給客人自己下載。系統不會自動刪照片，過了跟客人保證的日期會提醒你，要刪由你自己按。"
      >
        <Link href="/admin/id-photos/new" className={btn.main}>
          <PlusIcon className="size-4" />
          新增證件照
        </Link>
      </PageHeader>
      <Suspense fallback={<p className="text-ink-4">載入中…</p>}>
        <Shares searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

function tabHref(tab: ShareTab, filter?: ShareFilter) {
  const qs = new URLSearchParams();
  if (tab !== "all") qs.set("tab", tab);
  if (filter?.q) qs.set("q", filter.q);
  const s = qs.toString();
  return s ? `/admin/id-photos?${s}` : "/admin/id-photos";
}

async function Shares({
  searchParams,
}: Pick<PageProps<"/admin/id-photos">, "searchParams">) {
  await requireAdmin();
  const sp = await searchParams;
  const filter = shareFilterInput.parse({
    tab: firstParam(sp.tab),
    q: firstParam(sp.q),
    page: firstParam(sp.page),
  });
  const now = new Date();
  const today = taipeiToday(now);
  const [{ rows, total }, counts] = await Promise.all([
    listShares(filter, now),
    shareCounts(now),
  ]);

  return (
    <>
      {counts.due > 0 && (
        <div className="bg-warn-bg text-warn-fg flex flex-wrap items-center gap-3 rounded-[10px] px-4 py-3">
          <span className="min-w-60 flex-1 leading-relaxed">
            <b>有 {counts.due} 位客人的照片已經過了保證保存日，可以刪了。</b>
            不刪也沒關係，會一直留著。
          </span>
          {filter.tab !== "due" && (
            <Link
              href={tabHref("due")}
              className={`${btn.secondary} border-warn-dot text-warn-fg`}
            >
              只看這 {counts.due} 筆
            </Link>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <nav aria-label="篩選" className="flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={tabHref(t.key, filter)}
              aria-current={filter.tab === t.key ? "page" : undefined}
              className={`inline-flex h-9 items-center rounded-full border px-3.5 text-[13px] font-medium ${
                filter.tab === t.key
                  ? "border-ink bg-ink text-white"
                  : "border-admin-field text-ink-2 hover:border-ink-4 bg-white"
              }`}
            >
              {t.label} {counts[t.key]}
            </Link>
          ))}
        </nav>
        <form className="flex max-w-[320px] min-w-60 flex-1 sm:ml-auto">
          {filter.tab !== "all" && (
            <input type="hidden" name="tab" value={filter.tab} />
          )}
          <label
            className={`${field} text-ink-4 focus-within:border-accent focus-within:ring-accent-soft flex flex-1 items-center gap-2 focus-within:ring-3`}
          >
            <SearchIcon className="size-4 shrink-0" />
            <span className="sr-only">搜尋客人</span>
            <input
              type="search"
              name="q"
              defaultValue={filter.q ?? ""}
              placeholder="客人姓名或電話（按 Enter）"
              className="text-ink min-w-0 flex-1 bg-transparent outline-none"
            />
          </label>
        </form>
      </div>

      {rows.length === 0 ? (
        <EmptyState>
          {counts.all === 0
            ? "還沒有證件照，按右上角「新增證件照」開始"
            : "沒有符合條件的證件照"}
        </EmptyState>
      ) : (
        <Card>
          <IdShareTable
            rows={rows.map((r) => {
              return {
                id: r.id,
                url: shareUrl(r.token),
                name: r.customerName,
                phone: r.customerPhone && formatPhone(r.customerPhone),
                photos: r.photos.map((p) =>
                  p.size === "other" && p.note
                    ? p.note
                    : idPhotoSizeLabel(p.size),
                ),
                lastOpened: r.lastOpenedAt && formatTaipeiTime(r.lastOpenedAt),
                created: formatTaipeiTime(r.createdAt),
                keepUntil: formatFullDay(r.keepUntil),
                daysLeft: daysLeft(r.keepUntil, today),
              };
            })}
          />
          <Pagination
            path="/admin/id-photos"
            params={{
              ...filter,
              tab: filter.tab === "all" ? undefined : filter.tab,
            }}
            page={filter.page}
            total={total}
            unit="位"
          />
        </Card>
      )}
    </>
  );
}
