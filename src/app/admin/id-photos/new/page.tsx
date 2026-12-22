import { Suspense } from "react";
import type { Metadata } from "next";
import { BackLink } from "@/components/admin/back-link";
import { IdShareForm } from "@/components/admin/id-share-form";
import { PageHeader } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/session";
import { taipeiToday } from "@/lib/shop-days";

export const metadata: Metadata = { title: "新增證件照｜後台" };

export default function NewIdSharePage() {
  return (
    <main className="mx-auto grid w-full max-w-[760px] grid-cols-1 gap-5">
      <BackLink href="/admin/id-photos">證件照分享</BackLink>
      <PageHeader title="新增證件照" />
      <Suspense fallback={<p className="text-ink-4">載入中…</p>}>
        <NewShare />
      </Suspense>
    </main>
  );
}

async function NewShare() {
  await requireAdmin();
  return <IdShareForm from={taipeiToday(new Date())} />;
}
