"use client";

import { useCallback, useEffect, useState } from "react";
import type { SiteContent, SiteLang } from "@/lib/site-content-types";

const LANG_KEY = "brand-lang";

/** Client-safe empty content (no server IO imports). */
function clientEmpty(): SiteContent {
  return {
    brand: "Melike SEVİNÇ",
    contact: {
      email: "melike@melikesevinc.com",
      phone: "+90 850 532 7262",
      whatsapp: "908505327262",
      instagram: "bymelikesevinc",
      instagramUrl: "https://www.instagram.com/bymelikesevinc",
      address: "",
    },
    home: {
      heroTitle: { tr: "Art Shapes Another Reality", en: "Art Shapes Another Reality" },
      heroSubtitle: { tr: "", en: "" },
      heroCta: { tr: "Eserleri Keşfet", en: "Discover Works" },
      heroImage: "",
      pressLabel: { tr: "VOGUE'da", en: "In VOGUE" },
      pressBody: { tr: "", en: "" },
      pressImage: "",
      teaserImage1: "",
      teaserImage2: "",
      footerTagline: { tr: "More than Sculpture", en: "More than Sculpture" },
    },
    catalog: {
      title: { tr: "Koleksiyonlar", en: "Collections" },
      intro: { tr: "", en: "" },
      specialTitle: { tr: "Özel Projeler", en: "Special Projects" },
      specialBody: { tr: "", en: "" },
      specialCta: { tr: "İletişime Geç", en: "Get in Touch" },
      specialImage: "",
    },
    about: {
      title: { tr: "Ben Kimim?", en: "About Me" },
      intro: { tr: "", en: "" },
      body: { tr: "", en: "" },
      portraitImage: "",
      highlights: [],
    },
    contactPage: {
      title: { tr: "İletişim", en: "Contact" },
      intro: { tr: "", en: "" },
      formNote: { tr: "", en: "" },
    },
    updatedAt: "",
  };
}

export function useSiteLang() {
  const [lang, setLangState] = useState<SiteLang>("tr");

  useEffect(() => {
    try {
      const stored = localStorage.getItem(LANG_KEY);
      if (stored === "en" || stored === "tr") setLangState(stored);
    } catch {
      /* ignore */
    }
  }, []);

  const setLang = useCallback((next: SiteLang) => {
    setLangState(next);
    try {
      localStorage.setItem(LANG_KEY, next);
    } catch {
      /* ignore */
    }
  }, []);

  return { lang, setLang };
}

export function useSiteContent() {
  const [content, setContent] = useState<SiteContent>(clientEmpty);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/site");
        if (!res.ok) return;
        const data = (await res.json()) as SiteContent;
        if (!cancelled && data?.brand) setContent(data);
      } catch {
        /* keep defaults */
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { content, loading };
}
