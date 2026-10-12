"use client";

import { t } from "@/lib/site-content-types";
import { BrandMedia } from "./BrandMedia";
import { useBrand } from "./BrandShell";

export function BrandAbout() {
  const { content, lang } = useBrand();
  const a = content.about;
  const paragraphs = t(a.body, lang)
    .split(/\n\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div className="mx-auto max-w-3xl px-5 pb-12 pt-6">
      <div className="relative mb-8 inline-block">
        <div
          className="brand-blob brand-blob-peach absolute -inset-x-6 -inset-y-3 opacity-80"
          aria-hidden
        />
        <h1 className="brand-display relative z-10 text-4xl md:text-5xl">
          {t(a.title, lang)}
        </h1>
      </div>

      {a.portraitImage ? (
        <div className="relative mb-10">
          <div
            className="brand-blob brand-blob-lavender absolute -inset-4 opacity-70"
            aria-hidden
          />
          <BrandMedia
            src={a.portraitImage}
            alt={content.brand}
            className="relative z-10 aspect-[4/5] max-w-md"
          />
        </div>
      ) : null}

      {t(a.intro, lang) ? (
        <p className="brand-display text-2xl leading-snug md:text-3xl">
          {t(a.intro, lang)}
        </p>
      ) : null}

      <div className="mt-8 space-y-5 text-[0.98rem] leading-relaxed text-[var(--brand-muted)]">
        {paragraphs.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>

      {a.highlights.length ? (
        <div className="mt-12 grid gap-5">
          {a.highlights.map((h, i) => (
            <article
              key={h.id}
              className="relative overflow-hidden rounded-[1.75rem] bg-white/70 p-5"
            >
              <div
                className={`brand-blob absolute -right-8 -top-8 h-32 w-32 opacity-70 ${
                  i % 2 === 0 ? "brand-blob-lime" : "brand-blob-sky"
                }`}
                aria-hidden
              />
              <div className="relative z-10 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-center">
                <div>
                  <h2 className="brand-display text-2xl">{t(h.title, lang)}</h2>
                  {t(h.body, lang) ? (
                    <p className="mt-2 text-sm leading-relaxed text-[var(--brand-muted)]">
                      {t(h.body, lang)}
                    </p>
                  ) : null}
                </div>
                {h.imageUrl ? (
                  <BrandMedia
                    src={h.imageUrl}
                    alt={t(h.title, lang)}
                    className="aspect-square w-full max-w-[10rem]"
                  />
                ) : null}
              </div>
            </article>
          ))}
        </div>
      ) : null}
    </div>
  );
}
