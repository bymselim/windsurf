"use client";

import { t } from "@/lib/site-content-types";
import { useBrand } from "./BrandShell";

export function BrandContact() {
  const { content, lang } = useBrand();
  const c = content.contact;
  const p = content.contactPage;
  const wa = c.whatsapp.replace(/\D/g, "");

  return (
    <div className="mx-auto max-w-2xl px-5 pb-12 pt-6">
      <div className="relative mb-6 inline-block">
        <div
          className="brand-blob brand-blob-sky absolute -inset-x-5 -inset-y-2 opacity-80"
          aria-hidden
        />
        <h1 className="brand-display relative z-10 text-4xl md:text-5xl">
          {t(p.title, lang)}
        </h1>
      </div>

      {t(p.intro, lang) ? (
        <p className="mb-8 text-[var(--brand-muted)]">{t(p.intro, lang)}</p>
      ) : null}

      <div className="space-y-4 rounded-[2rem] bg-white/70 p-6">
        {c.email ? (
          <a
            href={`mailto:${c.email}`}
            className="brand-btn brand-btn-primary w-full"
          >
            {c.email}
          </a>
        ) : null}
        {wa ? (
          <a
            href={`https://wa.me/${wa}`}
            target="_blank"
            rel="noopener noreferrer"
            className="brand-btn brand-btn-ghost w-full"
          >
            WhatsApp · {c.phone || wa}
          </a>
        ) : null}
        {c.phone ? (
          <a href={`tel:${c.phone.replace(/\s/g, "")}`} className="brand-btn brand-btn-outline w-full">
            {c.phone}
          </a>
        ) : null}
        {c.instagramUrl ? (
          <a
            href={c.instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="brand-btn brand-btn-outline w-full"
          >
            Instagram · @{c.instagram.replace(/^@/, "")}
          </a>
        ) : null}
      </div>

      {t(p.formNote, lang) ? (
        <p className="mt-6 text-center text-sm text-[var(--brand-muted)]">
          {t(p.formNote, lang)}
        </p>
      ) : null}

      {c.address ? (
        <p className="mt-4 text-center text-sm text-[var(--brand-muted)]">{c.address}</p>
      ) : null}
    </div>
  );
}
