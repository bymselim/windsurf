"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { t } from "@/lib/site-content-types";
import { BrandMedia } from "./BrandMedia";
import { useBrand } from "./BrandShell";

type Category = { name: string; color?: string };
type Artwork = {
  id: string;
  category: string;
  imageUrl: string;
  thumbnailUrl?: string;
  titleTR: string;
  titleEN: string;
  mediaType?: string;
};

const BLOB_COLORS = [
  "brand-blob-lavender",
  "brand-blob-lime",
  "brand-blob-peach",
  "brand-blob-sky",
  "brand-blob-pink",
];

export function BrandCatalog() {
  const { content, lang } = useBrand();
  const [categories, setCategories] = useState<Category[]>([]);
  const [artworks, setArtworks] = useState<Artwork[]>([]);
  const [filter, setFilter] = useState<string>("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [cRes, aRes] = await Promise.all([
          fetch("/api/categories"),
          fetch("/api/artworks"),
        ]);
        const cats = cRes.ok ? ((await cRes.json()) as Category[]) : [];
        const arts = aRes.ok ? ((await aRes.json()) as Artwork[]) : [];
        if (!cancelled) {
          setCategories(Array.isArray(cats) ? cats : []);
          setArtworks(Array.isArray(arts) ? arts : []);
        }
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

  const byCat = useMemo(() => {
    const map = new Map<string, Artwork[]>();
    for (const a of artworks) {
      const key = a.category || "Other";
      const list = map.get(key) || [];
      list.push(a);
      map.set(key, list);
    }
    return map;
  }, [artworks]);

  const series = useMemo(() => {
    const names = categories.length
      ? categories.map((c) => c.name)
      : Array.from(byCat.keys());
    return names
      .map((name) => {
        const works = byCat.get(name) || [];
        const cover = works[0];
        return { name, cover, count: works.length, works };
      })
      .filter((s) => s.count > 0);
  }, [byCat, categories]);

  const filteredWorks = filter ? byCat.get(filter) || [] : [];
  const showWorks = Boolean(filter);

  const chips = [
    { id: "", label: lang === "tr" ? "Tümü" : "All" },
    ...categories.map((c) => ({ id: c.name, label: c.name })),
  ];

  return (
    <div className="mx-auto max-w-6xl px-5 pb-12 pt-6">
      <div className="relative mb-6 inline-block">
        <div
          className="brand-blob brand-blob-lime absolute -inset-x-4 -inset-y-2 opacity-80"
          aria-hidden
        />
        <h1 className="brand-display relative z-10 text-4xl md:text-5xl">
          {t(content.catalog.title, lang)}
        </h1>
      </div>
      {t(content.catalog.intro, lang) ? (
        <p className="mb-6 max-w-xl text-[var(--brand-muted)]">
          {t(content.catalog.intro, lang)}
        </p>
      ) : null}

      <div className="-mx-5 mb-8 flex gap-2 overflow-x-auto px-5 pb-1">
        {chips.map((chip) => (
          <button
            key={chip.id || "all"}
            type="button"
            className={`brand-chip ${filter === chip.id ? "brand-chip-active" : ""}`}
            onClick={() => setFilter(chip.id)}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-[var(--brand-muted)]">
          {lang === "tr" ? "Yükleniyor…" : "Loading…"}
        </p>
      ) : showWorks ? (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-6">
          {filteredWorks.map((w, i) => {
            const title = lang === "en" ? w.titleEN || w.titleTR : w.titleTR || w.titleEN;
            return (
              <Link
                key={w.id}
                href={`/katalog/${encodeURIComponent(w.id)}`}
                className="group relative block overflow-hidden rounded-[1.75rem] bg-white/60 p-3 transition hover:-translate-y-0.5"
              >
                <div
                  className={`brand-blob ${BLOB_COLORS[i % BLOB_COLORS.length]} absolute inset-x-3 bottom-14 top-6 opacity-75`}
                  aria-hidden
                />
                <BrandMedia
                  src={w.thumbnailUrl || w.imageUrl}
                  alt={title}
                  contain
                  className="relative z-10 aspect-[3/4] bg-transparent"
                />
                <div className="relative z-10 mt-3 flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-semibold">{title}</p>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-ink)] text-white">
                    →
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-6">
          {series.map((s, i) => {
            const title = `${s.name} ${lang === "tr" ? "Serisi" : "Series"}`;
            return (
              <button
                key={s.name}
                type="button"
                onClick={() => setFilter(s.name)}
                className="group relative block w-full overflow-hidden rounded-[1.75rem] bg-white/60 p-3 text-left transition hover:-translate-y-0.5"
              >
                <div
                  className={`brand-blob ${BLOB_COLORS[i % BLOB_COLORS.length]} absolute inset-x-3 bottom-14 top-6 opacity-75`}
                  aria-hidden
                />
                <BrandMedia
                  src={s.cover?.thumbnailUrl || s.cover?.imageUrl || ""}
                  alt={title}
                  contain
                  className="relative z-10 aspect-[3/4] bg-transparent"
                />
                <div className="relative z-10 mt-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold tracking-wide uppercase">
                      {s.name}
                    </p>
                    <p className="text-xs text-[var(--brand-muted)]">
                      {s.count} {lang === "tr" ? "eser" : "works"}
                    </p>
                  </div>
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--brand-ink)] text-white transition group-hover:scale-105">
                    →
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      <section className="relative mt-12 overflow-hidden rounded-[2rem] bg-[#1c1a17] px-6 py-10 text-white md:px-10">
        {content.catalog.specialImage ? (
          <div className="absolute inset-0 opacity-35">
            <BrandMedia
              src={content.catalog.specialImage}
              alt=""
              className="h-full rounded-none"
            />
          </div>
        ) : null}
        <div className="relative z-10 max-w-lg">
          <h2 className="brand-display text-3xl md:text-4xl">
            {t(content.catalog.specialTitle, lang)}
          </h2>
          {t(content.catalog.specialBody, lang) ? (
            <p className="mt-3 text-sm leading-relaxed text-white/75">
              {t(content.catalog.specialBody, lang)}
            </p>
          ) : null}
          <Link
            href="/iletisim"
            className="brand-btn mt-6 !bg-white !text-[var(--brand-ink)]"
          >
            {t(content.catalog.specialCta, lang)}
            <span aria-hidden>→</span>
          </Link>
        </div>
      </section>
    </div>
  );
}
