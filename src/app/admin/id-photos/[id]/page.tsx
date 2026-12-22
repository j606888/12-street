import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { BackLink } from "@/components/admin/back-link";
import { CopyButton } from "@/components/admin/copy-button";
import { DeleteSharesButton } from "@/components/admin/delete-shares-button";
import { ShareQr } from "@/components/admin/share-qr";
import { ShareStatePill } from "@/components/admin/share-state-pill";
import { btn, Card, field } from "@/components/admin/ui";
import { ExternalLinkIcon } from "@/components/icons";
import { formatBytes, formatTaipeiTime } from "@/lib/format";
import {
  daysLeft,
  formatFullDay,
  formatPhone,
  idPhotoSizeLabel,
} from "@/lib/id-photos";
import { getShare, shareUrl } from "@/lib/id-shares";
import { qrShape } from "@/lib/qr";
import { requireAdmin } from "@/lib/session";
import { taipeiToday } from "@/lib/shop-days";
import { SHOP } from "@/lib/shop-info";

export const metadata: Metadata = { title: "分享證件照｜後台" };

type Props = PageProps<"/admin/id-photos/[id]">;

export default function IdSharePage({ params, searchParams }: Props) {
  return (
    <main className="mx-auto grid w-full max-w-[760px] grid-cols-1 gap-5">
      <BackLink href="/admin/id-photos">證件照分享</BackLink>
      <Suspense fallback={<p className="text-ink-4">載入中…</p>}>
        <Share params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Share({ params, searchParams }: Props) {
  await requireAdmin();
  const id = z.uuid().safeParse((await params).id);
  const share = id.success ? await getShare(id.data) : null;
  if (!share) notFound();
  const created = (await searchParams).created === "1";

  const url = shareUrl(share.token);
  const left = daysLeft(share.keepUntil, taipeiToday(new Date()));
  const keepUntil = formatFullDay(share.keepUntil);
  const ready = share.photos.length > 0;

  return (
    <>
      <header>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight">
            {share.customerName} 的證件照
          </h1>
          <ShareStatePill opened={!!share.lastOpenedAt} />
        </div>
        <p className="text-ink-3 mt-1 text-[13px]">
          {share.customerPhone ? formatPhone(share.customerPhone) : "沒留電話"}
          ・{formatTaipeiTime(share.createdAt)} 建立
        </p>
      </header>

      {!ready ? (
        <p className="bg-danger-bg text-danger-fg rounded-[10px] px-4 py-3 font-medium">
          照片沒有傳完，網址還不能給客人。請按下面的「加照片、改備註」補上。
        </p>
      ) : (
        created && (
          <p className="bg-ok-bg text-ok-fg rounded-[10px] px-4 py-3 font-medium">
            建立好了。讓客人掃 QR code，或把網址傳給客人。
          </p>
        )
      )}

      {ready && (
        <Card>
          <div className="flex flex-wrap gap-7 p-6">
            <ShareQr
              qr={qrShape(url)}
              customerName={share.customerName}
              keepUntil={keepUntil}
              shopName={SHOP.name}
            />
            <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-4.5">
              <div>
                <label
                  htmlFor="share-url"
                  className="mb-1.5 block text-[13.5px] font-semibold"
                >
                  給客人的網址
                </label>
                <div className="flex gap-2">
                  <input
                    id="share-url"
                    readOnly
                    value={url}
                    className={`${field} bg-admin-hover min-w-0 flex-1 text-[13px]`}
                  />
                  <CopyButton
                    text={url}
                    label="複製網址"
                    className={btn.main}
                  />
                </div>
                <p className="text-ink-3 mt-2 text-xs leading-relaxed">
                  有這個網址的人都看得到照片，只給客人本人。
                </p>
                <a
                  href={`/p/${share.token}`}
                  target="_blank"
                  rel="noopener"
                  className={`${btn.link} mt-1 inline-flex items-center gap-1 py-1 text-[13px]`}
                >
                  看客人會看到的頁面（你打開不會算）
                  <ExternalLinkIcon className="size-3.5" />
                </a>
              </div>
              <dl className="grid gap-3 sm:grid-cols-2">
                <div className="bg-admin-hover rounded-[10px] px-3.5 py-3">
                  <dt className="text-ink-3 text-xs">保證保存到</dt>
                  <dd className="mt-1 font-semibold tabular-nums">
                    {keepUntil}
                  </dd>
                  <dd
                    className={`mt-0.5 text-xs ${left < 0 ? "text-warn-fg" : "text-ink-3"}`}
                  >
                    {left < 0
                      ? `已過 ${-left} 天，可以刪了`
                      : `還有 ${left} 天，到期只提醒不自動刪`}
                  </dd>
                </div>
                <div className="bg-admin-hover rounded-[10px] px-3.5 py-3">
                  <dt className="text-ink-3 text-xs">客人最後打開</dt>
                  <dd className="mt-1 font-semibold">
                    {share.lastOpenedAt
                      ? formatTaipeiTime(share.lastOpenedAt)
                      : "還沒打開過"}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </Card>
      )}

      <Card
        title={`照片 ${share.photos.length} 張`}
        action={
          <Link
            href={`/admin/id-photos/${share.id}/edit`}
            className={btn.secondary}
          >
            加照片、改備註
          </Link>
        }
      >
        {ready && (
          <ul className="grid gap-4 p-5 sm:grid-cols-2">
            {share.photos.map((p) => (
              <li key={p.id} className="flex min-w-0 items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.thumbUrl}
                  alt=""
                  className="border-admin-line h-18 w-14 shrink-0 rounded border object-contain"
                />
                <div className="min-w-0">
                  <div className="font-semibold">
                    {idPhotoSizeLabel(p.size)}
                  </div>
                  <div className="text-ink-3 mt-0.5 text-[13px] break-words">
                    {p.note && `${p.note}・`}
                    {formatBytes(p.sizeBytes)}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <section className="border-admin-line flex flex-wrap items-center gap-3 rounded-xl border bg-white px-5 py-4">
        <div className="flex-[1_1_300px]">
          <div className="font-semibold">要刪除這位客人的照片？</div>
          <div className="text-ink-3 mt-0.5 text-[13px]">
            系統不會自動刪。你按了刪除，網址和 QR code 才會失效，照片救不回來。
          </div>
        </div>
        <DeleteSharesButton
          shareIds={[share.id]}
          label="刪除照片和連結"
          question="確定刪除嗎？刪除後無法復原。"
          redirectTo="/admin/id-photos"
        />
      </section>
    </>
  );
}
