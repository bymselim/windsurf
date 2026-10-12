"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { SiteContent, SiteLang } from "@/lib/site-content-types";
import { t } from "@/lib/site-content-types";
import { useSiteContent, useSiteLang } from "./useSiteContent";

const LINKS: { href: string; tr: string; en: string }[] = [
  { href: "/", tr: "Ana Sayfa", en: "Home" },
  { href: "/katalog", tr: "Katalog", en: "Catalog" },
  { href: "/ben-kimim", tr: "Ben Kimim", en: "About" },
  { href: "/iletisim", tr: "İletişim", en: "Contact" },
  { href: "/verify-your-art", tr: "Verify Your Art", en: "Verify Your Art" },
];

type BrandCtx = {
  content: SiteContent;
  loading: boolean;
  lang: SiteLang;
  setLang: (l: SiteLang) => void;
};

const BrandContext = createContext<BrandCtx | null>(null);

export function useBrand(): BrandCtx {
  const ctx = useContext(BrandContext);
  if (!ctx) throw new Error("useBrand must be used within BrandShell");
  return ctx;
}

function BrandNav() {
  const { content, lang, setLang } = useBrand();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.body.classList.toggle("modal-open", open);
    return () => document.body.classList.remove("modal-open");
  }, [open]);

  return (
    <>
      <header className="brand-nav">
        <div className="brand-nav-inner">
          <Link href="/" className="brand-logo">
            {content.brand}
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="brand-chip text-xs"
              onClick={() => setLang(lang === "tr" ? "en" : "tr")}
              aria-label="Language"
            >
              {lang === "tr" ? "TR" : "EN"}
            </button>
            <button
              type="button"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-black/10 bg-white/70"
              aria-label={lang === "tr" ? "Menü" : "Menu"}
              onClick={() => setOpen(true)}
            >
              <span className="flex flex-col gap-1.5" aria-hidden>
                <span className="block h-0.5 w-5 bg-[var(--brand-ink)]" />
                <span className="block h-0.5 w-5 bg-[var(--brand-ink)]" />
                <span className="block h-0.5 w-3.5 bg-[var(--brand-ink)]" />
              </span>
            </button>
          </div>
        </div>
      </header>

      {open ? (
        <div className="brand-menu" role="dialog" aria-modal="true">
          <button
            type="button"
            className="absolute inset-0 cursor-default"
            aria-label="Close"
            onClick={() => setOpen(false)}
          />
          <div className="brand-menu-panel">
            <div className="mb-4 flex items-center justify-between">
              <span className="brand-logo text-lg">{content.brand}</span>
              <button
                type="button"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-black/10 text-lg"
                aria-label="Close"
                onClick={() => setOpen(false)}
              >
                x
              </button>
            </div>
            {LINKS.map((link) => {
              const active =
                link.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`brand-menu-link ${active ? "opacity-100" : "opacity-70"}`}
                >
                  {lang === "tr" ? link.tr : link.en}
                </Link>
              );
            })}
          </div>
        </div>
      ) : null}
    </>
  );
}

function BrandFooter() {
  const { content, lang } = useBrand();
  const wa = content.contact.whatsapp.replace(/\D/g, "");
  return (
    <footer className="brand-footer">
      <div className="brand-footer-inner">
        <div>
          <p className="brand-display text-2xl">{content.brand}</p>
          <p className="mt-1 text-sm text-[var(--brand-muted)]">
            {t(content.home.footerTagline, lang)}{" "}
            <span className="brand-heart" aria-hidden>
              ♡
            </span>
          </p>
        </div>
        <div className="flex flex-wrap gap-3 text-sm">
          <a
            href={`mailto:${content.contact.email}`}
            className="underline-offset-2 hover:underline"
          >
            {content.contact.email}
          </a>
          {wa ? (
            <a
              href={`https://wa.me/${wa}`}
              target="_blank"
              rel="noopener noreferrer"
              className="underline-offset-2 hover:underline"
            >
              WhatsApp
            </a>
          ) : null}
          {content.contact.instagramUrl ? (
            <a
              href={content.contact.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline-offset-2 hover:underline"
            >
              @{content.contact.instagram.replace(/^@/, "")}
            </a>
          ) : null}
        </div>
      </div>
    </footer>
  );
}

export function BrandShell({ children }: { children: ReactNode }) {
  const { content, loading } = useSiteContent();
  const { lang, setLang } = useSiteLang();
  const value = useMemo(
    () => ({ content, loading, lang, setLang }),
    [content, loading, lang, setLang]
  );

  return (
    <BrandContext.Provider value={value}>
      <div className="brand-root" data-lang={lang}>
        <BrandNav />
        <main>{children}</main>
        <BrandFooter />
      </div>
    </BrandContext.Provider>
  );
}
