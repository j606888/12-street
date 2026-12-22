"use client";

import type { QrShape } from "@/lib/qr";
import { btn } from "./ui";

const PNG_SIZE = 1000;

/** PNG data URL of the code, drawn on whole pixels so the edges stay sharp. */
function qrPng({ path, size }: QrShape) {
  const scale = Math.ceil(PNG_SIZE / size);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(scale, scale);
  ctx.fillStyle = "#000";
  ctx.fill(new Path2D(path));
  return canvas.toDataURL("image/png");
}

const SLIP_CSS = `
  @page { margin: 12mm }
  body { margin: 0; font-family: sans-serif; text-align: center; color: #000 }
  h1 { font-size: 18pt; margin: 0 0 2mm }
  img { width: 60mm; height: 60mm }
  p { font-size: 12pt; margin: 2mm 0 }
`;

/** Prints a small slip with just the code, through a hidden frame. */
function printSlip(png: string, title: string, lines: string[]) {
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0";
  document.body.append(frame);
  const win = frame.contentWindow!;
  const doc = win.document;
  const add = (tag: string, text: string) => {
    const el = doc.createElement(tag);
    el.textContent = text;
    return el;
  };
  const img = doc.createElement("img");
  doc.head.append(add("style", SLIP_CSS));
  doc.body.append(
    add("h1", title),
    img,
    ...lines.map((line) => add("p", line)),
  );
  win.addEventListener("afterprint", () => setTimeout(() => frame.remove()));
  img.onload = () => {
    win.focus();
    win.print();
  };
  img.src = png;
}

export function ShareQr({
  qr,
  customerName,
  keepUntil,
  shopName,
}: {
  qr: QrShape;
  customerName: string;
  keepUntil: string;
  shopName: string;
}) {
  function download() {
    const a = document.createElement("a");
    a.href = qrPng(qr);
    a.download = `${customerName}_證件照QR.png`;
    a.click();
  }

  return (
    <div className="flex shrink-0 flex-col items-center gap-3">
      <svg
        viewBox={`0 0 ${qr.size} ${qr.size}`}
        role="img"
        aria-label="給客人掃的 QR code"
        shapeRendering="crispEdges"
        className="border-admin-line size-58 rounded-xl border bg-white"
      >
        <path d={qr.path} fill="#000" />
      </svg>
      <div className="flex gap-2">
        <button type="button" onClick={download} className={btn.secondary}>
          下載 QR 圖片
        </button>
        <button
          type="button"
          onClick={() =>
            printSlip(qrPng(qr), `${customerName} 的證件照`, [
              "用手機相機掃描，就可以下載照片",
              `至少保存到 ${keepUntil}，請記得先存起來`,
              shopName,
            ])
          }
          className={btn.secondary}
        >
          列印
        </button>
      </div>
    </div>
  );
}
