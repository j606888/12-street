import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { BackLink } from "@/components/admin/back-link";
import { IdShareForm } from "@/components/admin/id-share-form";
import { PageHeader } from "@/components/admin/ui";
import type { IdPhotoSize } from "@/lib/id-photos";
import { getShare } from "@/lib/id-shares";
import { requireAdmin } from "@/lib/session";
import { taipeiToday } from "@/lib/shop-days";

export const metadata: Metadata = { title: "修改證件照｜後台" };

export default function EditIdSharePage({
  params,
}: PageProps<"/admin/id-photos/[id]/edit">) {
  return (
    <main className="mx-auto grid w-full max-w-[760px] grid-cols-1 gap-5">
      <Suspense fallback={<p className="text-ink-4">載入中…</p>}>
        <EditShare params={params} />
      </Suspense>
    </main>
  );
}

async function EditShare({
  params,
}: Pick<PageProps<"/admin/id-photos/[id]/edit">, "params">) {
  await requireAdmin();
  const id = z.uuid().safeParse((await params).id);
  const share = id.success ? await getShare(id.data) : null;
  if (!share) notFound();

  return (
    <>
      <BackLink href={`/admin/id-photos/${share.id}`}>
        {share.customerName} 的證件照
      </BackLink>
      <PageHeader
        title="修改證件照"
        description="網址和 QR code 不會變，客人不用重新掃。"
      />
      <IdShareForm
        from={taipeiToday(share.createdAt)}
        initial={{
          shareId: share.id,
          customerName: share.customerName,
          customerPhone: share.customerPhone ?? "",
          keepMonths: share.keepMonths,
          photos: share.photos.map((p) => ({
            photoId: p.id,
            fileName: p.fileName,
            sizeBytes: p.sizeBytes,
            size: p.size as IdPhotoSize,
            note: p.note ?? "",
            thumbUrl: p.thumbUrl,
          })),
        }}
      />
    </>
  );
}
