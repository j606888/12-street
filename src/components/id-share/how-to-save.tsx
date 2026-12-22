"use client";

import { useState } from "react";

const DEVICES = [
  {
    key: "iphone",
    label: "iPhone",
    steps: [
      <>
        <b>長按</b>上面的照片，大約 1 秒
      </>,
      <>
        跳出選單後，點「<b>儲存到照片</b>」
      </>,
      <>打開手機的「照片」App 就找得到了</>,
    ],
    tip: "也可以按「儲存這張照片」，再選「儲存影像」。在 LINE 裡長按沒反應？點右上角「⋯」→「以預設瀏覽器開啟」再試一次。",
  },
  {
    key: "android",
    label: "Android",
    steps: [
      <>
        點照片下面的「<b>儲存這張照片</b>」
      </>,
      <>畫面上方或下方會出現「下載完成」</>,
      <>打開「相簿」或「檔案 → 下載」就找得到了</>,
    ],
    tip: "找不到照片？在 LINE 裡打開的話，點右上角「⋯」→「以預設瀏覽器開啟」，再存一次。",
  },
  {
    key: "pc",
    label: "電腦",
    steps: [
      <>
        點照片下面的「<b>儲存這張照片</b>」
      </>,
      <>照片會存到電腦的「下載」資料夾</>,
    ],
    tip: "也可以在照片上按滑鼠右鍵 →「另存圖片」。",
  },
] as const;

export type Device = (typeof DEVICES)[number]["key"];

export function HowToSave({ device }: { device: Device }) {
  const [picked, setPicked] = useState(device);
  const { steps, tip } = DEVICES.find((d) => d.key === picked)!;

  return (
    <section className="border-line bg-card grid gap-4 rounded-2xl border p-5">
      <h2 className="text-xl font-bold">怎麼把照片存起來？</h2>
      <div
        role="group"
        aria-label="你用的裝置"
        className="bg-subtle grid grid-cols-3 gap-1.5 rounded-xl p-1"
      >
        {DEVICES.map((d) => (
          <button
            key={d.key}
            type="button"
            aria-pressed={d.key === picked}
            onClick={() => setPicked(d.key)}
            className={`h-11 rounded-[9px] text-base ${
              d.key === picked
                ? "bg-card font-bold shadow-sm"
                : "text-muted font-medium"
            }`}
          >
            {d.label}
          </button>
        ))}
      </div>
      <ol className="grid gap-3.5 text-[17px] leading-relaxed">
        {steps.map((step, i) => (
          <li key={i} className="flex items-start gap-3">
            <span className="bg-brand-tint text-brand-dark grid size-7 shrink-0 place-items-center rounded-full text-[15px] font-bold">
              {i + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      <p className="bg-background text-muted rounded-xl px-3.5 py-3 text-[15px] leading-relaxed">
        {tip}
      </p>
    </section>
  );
}
