"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { t } from "@/lib/site-content-types";
import { BrandMedia } from "./BrandMedia";
import { useBrand } from "./BrandShell";

type ArtworkLite = {
  id: string;
  imageUrl: string;
  thumbnailUrl?: string;
  isFeatured?: boolean;
};

export function BrandHome() {
  const { content, lang } = useBrand();
  const h = content.home;
  const [fallbacks, setFallbacks] = useState<string[]>([]);

  useEffect(() => {
    if (h.heroImage && h.teaserImage1 && h.teaserImage2) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/artworks?limit=8&page=1");
        if (!res.ok) return;
        const data = (await res.json()) as { items?: ArtworkLite[] } | ArtworkLite[];
        const items = Array.isArray(data) ? data : data.items || [];
        const urls = items
          .map((a) => a.thumbnailUrl || a.imageUrl)
          .filter(Boolean);
        if (!cancelled) setFallbacks(urls);
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [h.heroImage, h.teaserImage1, h.teaserImage2]);

  const heroSrc = h.heroImage || fallbacks[0] || "";
  const teaser1 = h.teaserImage1 || fallbacks[1] || "";
  const teaser2 = h.teaserImage2 || fallbacks[2] || "";
  const pressSrc = h.pressImage || fallbacks[3] || "";

  return (
    <div className="mx-auto max-w-6xl px-5 pb-10 pt-6 md:pt-10">
      <section className="relative overflow-hidden pb-10">
        <div
          className="brand-blob brand-blob-lavender brand-float absolute -right-8 top-8 h-64 w-64 md:h-80 md:w-80"
          aria-hidden
        />
        <div className="relative z-10 grid items-center gap-8 md:grid-cols-2">
          <div className="brand-fade-up">
            <h1 className="brand-display text-[2.6rem] leading-[1.05] md:text-6xl">
              {t(h.heroTitle, lang)}{" "}
              <span className="brand-heart" aria-hidden>
                ♡
              </span>
            </h1>
            {t(h.heroSubtitle, lang) ? (
              <p className="brand-fade-up-delay mt-4 max-w-md text-base leading-relaxed text-[var(--brand-muted)]">
                {t(h.heroSubtitle, lang)}
              </p>
            ) : null}
            <div className="brand-fade-up-delay-2 mt-7">
              <Link href="/katalog" className="brand-btn brand-btn-primary">
                {t(h.heroCta, lang)}
                <span aria-hidden>→</span>
              </Link>
            </div>
          </div>
          <div className="brand-fade-up-delay relative">
            <BrandMedia
              src={heroSrc}
              alt={content.brand}
              contain
              className="aspect-[4/5] bg-transparent md:aspect-square"
              width={1400}
            />
          </div>
        </div>
      </section>

      <section className="relative mt-6 grid gap-5 md:grid-cols-2">
        <div className="relative overflow-hidden rounded-[2rem] bg-[var(--brand-card)] p-5">
          <div
            className="brand-blob brand-blob-peach absolute -left-10 -top-10 h-40 w-40 opacity-80"
            aria-hidden
          />
          <div className="relative z-10">
            <p className="brand-display text-3xl">{t(h.pressLabel, lang)}</p>
            {t(h.pressBody, lang) ? (
              <p className="mt-2 text-sm leading-relaxed text-[var(--brand-muted)]">
                {t(h.pressBody, lang)}
              </p>
            ) : null}
            <BrandMedia
              src={pressSrc}
              alt={t(h.pressLabel, lang)}
              className="mt-4 aspect-[4/3]"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="relative overflow-hidden rounded-[1.75rem] bg-white/50 p-3">
            <div
              className="brand-blob brand-blob-pink absolute inset-x-2 bottom-2 top-8 opacity-70"
              aria-hidden
            />
            <BrandMedia
              src={teaser1}
              alt=""
              contain
              className="relative z-10 aspect-square bg-transparent"
            />
          </div>
          <div className="relative overflow-hidden rounded-[1.75rem] bg-white/50 p-3">
            <div
              className="brand-blob brand-blob-sky absolute inset-x-2 bottom-2 top-8 opacity-70"
              aria-hidden
            />
            <BrandMedia
              src={teaser2}
              alt=""
              contain
              className="relative z-10 aspect-square bg-transparent"
            />
          </div>
        </div>
      </section>
    </div>
  );
}
