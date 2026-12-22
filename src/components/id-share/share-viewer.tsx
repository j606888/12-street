"use client";

import { useEffect, useState } from "react";
import { recordShareOpened, type SharedPhoto } from "@/actions/id-share";
import { SHOP } from "@/lib/shop-info";
import { ConsentDialog } from "./consent-dialog";
import { HowToSave, type Device } from "./how-to-save";
import { SavePhotoButton } from "./save-photo-button";

const card =
  "border-line bg-card grid justify-items-center gap-3.5 rounded-2xl border p-5";

/** The customer's page: consent on every visit, then the photos to save. */
export function ShareViewer({
  token,
  customerName,
  keepUntil,
  titles,
  device,
}: {
  token: string;
  customerName: string;
  keepUntil: string;
  /** What the stand-ins say before the photos are handed over */
  titles: string[];
  device: Device;
}) {
  const [photos, setPhotos] = useState<SharedPhoto[] | null>(null);

  useEffect(() => {
    recordShareOpened({ token }).catch(() => {});
  }, [token]);

  const title = (
    <h1 className="text-[28px] leading-tight font-bold break-words">
      {customerName} 的證件照
    </h1>
  );

  if (!photos)
    return (
      <>
        {title}
        {/* Drawn stand-ins: the real photos are only sent after 我同意 */}
        {titles.map((t, i) => (
          <div key={i} className={card}>
            <Silhouette />
            <p className="text-lg font-bold">{t}</p>
          </div>
        ))}
        <ConsentDialog
          token={token}
          keepUntil={keepUntil}
          onAgreed={setPhotos}
        />
      </>
    );

  return (
    <>
      <div className="grid gap-2">
        {title}
        <p className="text-muted text-base">
          共 {photos.length} 張・至少保存到 {keepUntil}，請記得先存起來
        </p>
      </div>
      {photos.map((p) => (
        <section key={p.id} className={card}>
          {/* The original, not the preview: a long press saves exactly this file */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={p.url}
            alt={`${p.title}證件照`}
            className="border-line max-h-80 w-auto max-w-[190px] rounded border"
          />
          <div className="text-center">
            <h2 className="text-xl font-bold break-words">{p.title}</h2>
            {p.note && (
              <p className="text-muted mt-0.5 text-[15px]">{p.note}</p>
            )}
          </div>
          <SavePhotoButton token={token} photoId={p.id} />
        </section>
      ))}
      <HowToSave device={device} />
      <p className="text-muted mt-2 text-center text-[15px] leading-relaxed">
        存不下來或照片有問題，
        <br />
        請直接跟{SHOP.name}說。
      </p>
    </>
  );
}

function Silhouette() {
  return (
    <svg
      viewBox="0 0 70 90"
      aria-hidden="true"
      className="border-line w-42.5 rounded border blur-[9px]"
    >
      <rect width="70" height="90" className="fill-brand-tint" />
      <circle cx="35" cy="36" r="15" className="fill-field" />
      <path d="M7 90c0-19 12-29 28-29s28 10 28 29z" className="fill-field" />
    </svg>
  );
}
