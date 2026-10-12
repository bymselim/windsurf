"use client";

import { useState } from "react";
import { displayMediaSrc, isVideoUrl } from "@/lib/tanidikalan-media";

export function BrandMedia({
  src,
  alt,
  className = "",
  contain = false,
  width = 1200,
}: {
  src: string;
  alt: string;
  className?: string;
  contain?: boolean;
  width?: number;
}) {
  const [failed, setFailed] = useState(false);
  const url = (src || "").trim();
  if (!url || failed) {
    return (
      <div
        className={`brand-media flex items-center justify-center text-sm text-[var(--brand-muted)] ${className}`}
        aria-hidden
      >
        <span className="opacity-50">—</span>
      </div>
    );
  }

  const preview = displayMediaSrc(url, width);
  const video = isVideoUrl(url);
  const box = `brand-media ${contain ? "brand-media-contain" : ""} ${className}`;

  if (video) {
    return (
      <div className={box}>
        <video
          src={preview}
          muted
          playsInline
          autoPlay
          loop
          onError={() => setFailed(true)}
        />
      </div>
    );
  }

  return (
    <div className={box}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={preview} alt={alt} onError={() => setFailed(true)} />
    </div>
  );
}
