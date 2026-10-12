"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { BrandMedia } from "./BrandMedia";
import { useBrand } from "./BrandShell";

type Artwork = {
  id: string;
  category: string;
  imageUrl: string;
  thumbnailUrl?: string;
  titleTR: string;
  titleEN: string;
  descriptionTR: string | null;
  descriptionEN: string | null;
  dimensionsCM: string;
  priceTRY?: number;
  priceUSD?: number;
};

export function BrandArtworkDetail({ id }: { id: string }) {
  const { content, lang } = useBrand();
  const [artworks, setArtworks] = useState<Artwork[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeSrc, setActiveSrc] = useState("");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/artworks");
        const data = res.ok ? ((await res.json()) as Artwork[]) : [];
        if (!cancelled) setArtworks(Array.isArray(data) ? data : []);
      } catch {
        /* ignore */
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const artwork = useMemo(
    () => artworks.find((a) => a.id === id) || null,
    [artworks, id]
  );

  const similar = useMemo(() => {
    if (!artwork) return [];
    return artworks
      .filter((a) => a.category === artwork.category && a.id !== artwork.id)
      .slice(0, 4);
  }, [artworks, artwork]);

  useEffect(() => {
    if (artwork) setActiveSrc(artwork.imageUrl);
  }, [artwork]);

  const wa = content.contact.whatsapp.replace(/\D/g, "");
  const title = artwork
    ? lang === "en"
      ? artwork.titleEN || artwork.titleTR
      : artwork.titleTR || artwork.titleEN
    : "";
  const description = artwork
    ? lang === "en"
      ? artwork.descriptionEN || artwork.descriptionTR
      : artwork.descriptionTR || artwork.descriptionEN
    : "";

  const quoteMsg = encodeURIComponent(
    lang === "tr"
      ? `Merhaba, "${title}" eseri hakkında teklif almak istiyorum.`
      : `Hello, I'd like a quote for "${title}".`
  );

  if (loading) {
    return (
      <div className="px-5 py-16 text-center text-[var(--brand-muted)]">
        {lang === "tr" ? "Yükleniyor…" : "Loading…"}
      </div>
    );
  }

  if (!artwork) {
    return (
      <div className="px-5 py-16 text-center">
        <p className="text-[var(--brand-muted)]">
          {lang === "tr" ? "Eser bulunamadı." : "Artwork not found."}
        </p>
        <Link href="/katalog" className="brand-btn brand-btn-primary mt-6">
          {lang === "tr" ? "Kataloğa dön" : "Back to catalog"}
        </Link>
      </div>
    );
  }

  const thumbs = [artwork.imageUrl, artwork.thumbnailUrl].filter(
    (u, i, arr): u is string => Boolean(u) && arr.indexOf(u) === i
  );

  return (
    <div className="mx-auto max-w-6xl px-5 pb-12 pt-6">
      <Link
        href="/katalog"
        className="mb-4 inline-flex text-sm text-[var(--brand-muted)] underline-offset-2 hover:underline"
      >
        ← {lang === "tr" ? "Koleksiyonlar" : "Collections"}
      </Link>

      <div className="grid gap-8 md:grid-cols-[1.1fr_0.9fr]">
        <div className="relative">
          <div
            className="brand-blob brand-blob-sky absolute -inset-4 opacity-70"
            aria-hidden
          />
          <BrandMedia
            src={activeSrc || artwork.imageUrl}
            alt={title}
            contain
            className="relative z-10 aspect-[4/5] bg-transparent"
            width={1600}
          />
          {thumbs.length > 1 ? (
            <div className="relative z-10 mt-3 flex gap-2">
              {thumbs.map((src) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => setActiveSrc(src)}
                  className={`h-16 w-14 overflow-hidden rounded-xl border-2 ${
                    activeSrc === src ? "border-[var(--brand-ink)]" : "border-transparent"
                  }`}
                >
                  <BrandMedia src={src} alt="" className="h-full rounded-none" width={200} />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--brand-muted)]">
            {artwork.category}
          </p>
          <h1 className="brand-display mt-2 text-4xl md:text-5xl">{title}</h1>
          {description ? (
            <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-[var(--brand-muted)]">
              {description}
            </p>
          ) : null}

          <dl className="mt-6 space-y-3 border-t border-black/10 pt-5 text-sm">
            {artwork.dimensionsCM ? (
              <div className="flex justify-between gap-4">
                <dt className="text-[var(--brand-muted)]">
                  {lang === "tr" ? "Ölçüler" : "Dimensions"}
                </dt>
                <dd className="font-medium">{artwork.dimensionsCM}</dd>
              </div>
            ) : null}
            <div className="flex justify-between gap-4">
              <dt className="text-[var(--brand-muted)]">
                {lang === "tr" ? "Malzeme" : "Material"}
              </dt>
              <dd className="font-medium text-right">
                {lang === "tr"
                  ? "El işçiliği · özel kaplama"
                  : "Handcrafted · specialty plating"}
              </dd>
            </div>
          </dl>

          <div className="mt-8 flex flex-col gap-3">
            {wa ? (
              <a
                href={`https://wa.me/${wa}?text=${quoteMsg}`}
                target="_blank"
                rel="noopener noreferrer"
                className="brand-btn brand-btn-primary w-full"
              >
                {lang === "tr" ? "Teklif Al" : "Get a Quote"}
                <span aria-hidden>→</span>
              </a>
            ) : (
              <a
                href={`mailto:${content.contact.email}?subject=${encodeURIComponent(title)}`}
                className="brand-btn brand-btn-primary w-full"
              >
                {lang === "tr" ? "Teklif Al" : "Get a Quote"}
              </a>
            )}
            {wa ? (
              <a
                href={`https://wa.me/${wa}`}
                target="_blank"
                rel="noopener noreferrer"
                className="brand-btn brand-btn-ghost w-full"
              >
                {lang === "tr" ? "WhatsApp ile İletişime Geç" : "Contact on WhatsApp"}
              </a>
            ) : null}
            <Link href="/katalog" className="brand-btn brand-btn-outline w-full">
              {lang === "tr" ? "Benzer Eserler" : "Similar Works"}
            </Link>
          </div>
        </div>
      </div>

      {similar.length ? (
        <section className="mt-14">
          <h2 className="brand-display text-2xl">
            {lang === "tr" ? "Aynı seriden" : "From the same series"}
          </h2>
          <div className="mt-5 grid grid-cols-2 gap-4 md:grid-cols-4">
            {similar.map((s) => (
              <Link
                key={s.id}
                href={`/katalog/${encodeURIComponent(s.id)}`}
                className="rounded-2xl bg-white/60 p-2"
              >
                <BrandMedia
                  src={s.thumbnailUrl || s.imageUrl}
                  alt={lang === "en" ? s.titleEN : s.titleTR}
                  contain
                  className="aspect-square bg-transparent"
                />
                <p className="mt-2 truncate text-sm font-medium">
                  {lang === "en" ? s.titleEN || s.titleTR : s.titleTR || s.titleEN}
                </p>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <div className="relative mt-14 overflow-hidden rounded-[2rem] px-6 py-10">
        <div
          className="brand-blob brand-blob-lime absolute inset-y-0 right-0 w-2/3 opacity-90"
          aria-hidden
        />
        <p className="brand-display relative z-10 text-3xl italic">
          {tFooter(content, lang)}{" "}
          <span className="brand-heart" aria-hidden>
            ♡♡
          </span>
        </p>
      </div>
    </div>
  );
}

function tFooter(
  content: { home: { footerTagline: { tr: string; en: string } } },
  lang: "tr" | "en"
) {
  return lang === "en"
    ? content.home.footerTagline.en || content.home.footerTagline.tr
    : content.home.footerTagline.tr || content.home.footerTagline.en;
}
