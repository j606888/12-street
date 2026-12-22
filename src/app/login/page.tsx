import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ShopFooter } from "@/components/shop-footer";
import { ShopHeader } from "@/components/shop-header";
import { safeNextPath } from "@/lib/next-path";
import { getSession } from "@/lib/session";
import { LoginButtons } from "./login-buttons";

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <>
      <ShopHeader />
      <main className="mx-auto grid w-full max-w-md gap-5 px-5 py-10">
        <h1 className="text-[28px] leading-tight font-bold">用 LINE 登入</h1>
        <p className="text-muted text-[17px]">
          登入後就可以下單，也能查以前的訂單。
        </p>
        <Suspense>
          <Buttons searchParams={searchParams} />
        </Suspense>
      </main>
      <ShopFooter className="mt-auto" />
    </>
  );
}

async function Buttons({
  searchParams,
}: Pick<PageProps<"/login">, "searchParams">) {
  const { next, error } = await searchParams;
  const target = safeNextPath(next);
  if (!error) return <LoginButtons next={target} offerWebLogin={false} />;

  // Going back to a used LINE callback also ends up here, already signed in
  if (await getSession()) redirect(target);
  const cancelled = error === "access_denied";
  return (
    <>
      <div
        role="alert"
        className="grid gap-1 rounded-[14px] border border-amber-300 bg-amber-50 p-3.5 text-base text-amber-900"
      >
        <p className="font-bold">
          {cancelled ? "你剛剛取消了 LINE 登入" : "剛剛沒有登入成功"}
        </p>
        <p>
          {cancelled
            ? "要登入的話，再按一次下面的按鈕。"
            : "如果瀏覽器開著「私密瀏覽」（無痕模式），請換到一般分頁再登入一次，或按「改用網頁登入」。"}
        </p>
      </div>
      <LoginButtons next={target} offerWebLogin={!cancelled} />
    </>
  );
}
