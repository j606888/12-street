"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { LineButtonContent, lineButtonClass } from "@/components/line-login";

export function LoginButtons({
  next,
  offerWebLogin,
}: {
  next: string;
  /** Also offer signing in without switching to the LINE app. */
  offerWebLogin: boolean;
}) {
  const [pending, setPending] = useState<"app" | "web" | null>(null);
  const [failed, setFailed] = useState(false);

  async function signInWithLine(via: "app" | "web") {
    setPending(via);
    setFailed(false);
    const { error } = await authClient.signIn.social({
      provider: "line",
      callbackURL: next,
      // Better Auth adds `error=<code>`; the login page explains it
      errorCallbackURL: `/login?next=${encodeURIComponent(next)}`,
      // Without the LINE app the whole login stays in this tab, so it works in
      // private browsing too, where the app returns to a tab without our cookies
      // (https://developers.line.biz/en/docs/line-login/integrate-line-login/)
      ...(via === "web" && {
        additionalParams: { disable_auto_login: "true" },
      }),
    });
    if (error) {
      setPending(null);
      setFailed(true);
    }
  }

  return (
    <div className="mt-1 grid gap-3">
      <button
        type="button"
        onClick={() => signInWithLine("app")}
        disabled={pending !== null}
        className={`${lineButtonClass("lg")} disabled:cursor-wait`}
      >
        <LineButtonContent size="lg">
          {pending === "app" ? "前往 LINE…" : "用 LINE 登入"}
        </LineButtonContent>
      </button>
      {offerWebLogin && (
        <>
          <button
            type="button"
            onClick={() => signInWithLine("web")}
            disabled={pending !== null}
            className="border-brand bg-card text-brand-dark h-13.5 rounded-[14px] border-2 px-6 text-lg font-bold disabled:cursor-wait"
          >
            {pending === "web" ? "前往登入頁…" : "改用網頁登入"}
          </button>
          <p className="text-muted text-[15px]">
            網頁登入不會跳到 LINE App，要輸入你在 LINE 設定的 Email 和密碼。
          </p>
        </>
      )}
      {failed && (
        <p role="alert" className="text-danger-fg text-base">
          現在連不上 LINE 登入，請稍後再試一次。
        </p>
      )}
    </div>
  );
}
