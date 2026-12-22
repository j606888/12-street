import { Suspense } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import type { Device } from "@/components/id-share/how-to-save";
import { ShareViewer } from "@/components/id-share/share-viewer";
import { ShopHeader } from "@/components/shop-header";
import { formatFullDay, idPhotoCaption } from "@/lib/id-photos";
import { getShareByToken } from "@/lib/id-shares";
import { SHOP } from "@/lib/shop-info";

// No customer name here: chat apps show the title when the link is pasted
export const metadata: Metadata = {
  title: `你的證件照｜${SHOP.name}`,
  description: "打開連結就可以下載證件照",
  robots: { index: false, follow: false },
};

type Props = PageProps<"/p/[token]">;

/** Where a customer picks up their ID photos; the link comes from /admin/id-photos. */
export default function IdSharePublicPage({ params }: Props) {
  return (
    <>
      <ShopHeader />
      <main className="mx-auto grid w-full max-w-md gap-4 px-5 py-6">
        <Suspense fallback={<p className="text-muted py-10">載入中…</p>}>
          <Share params={params} />
        </Suspense>
      </main>
    </>
  );
}

function deviceOf(userAgent: string): Device {
  if (/iPhone|iPad|iPod/.test(userAgent)) return "iphone";
  return /Android/.test(userAgent) ? "android" : "pc";
}

async function Share({ params }: Pick<Props, "params">) {
  const share = await getShareByToken((await params).token);
  if (!share)
    return (
      <div className="grid gap-2 py-10 text-center">
        <h1 className="text-[28px] font-bold">這個連結已經失效</h1>
        <p className="text-muted text-[17px] leading-relaxed">
          照片可能已經刪除，或網址少貼了幾個字。
          <br />
          請直接跟{SHOP.name}說。
        </p>
      </div>
    );

  return (
    <ShareViewer
      token={share.token}
      customerName={share.customerName}
      keepUntil={formatFullDay(share.keepUntil)}
      titles={share.photos.map((p) => idPhotoCaption(p).title)}
      device={deviceOf((await headers()).get("user-agent") ?? "")}
    />
  );
}
