/** Ana websitesi CMS — tüm metin ve görseller admin’den düzenlenir. */

export type LocalizedText = {
  tr: string;
  en: string;
};

export type SiteHighlight = {
  id: string;
  title: LocalizedText;
  body: LocalizedText;
  imageUrl: string;
};

export type SiteContent = {
  brand: string;
  contact: {
    email: string;
    phone: string;
    whatsapp: string;
    instagram: string;
    instagramUrl: string;
    address: string;
  };
  home: {
    heroTitle: LocalizedText;
    heroSubtitle: LocalizedText;
    heroCta: LocalizedText;
    heroImage: string;
    pressLabel: LocalizedText;
    pressBody: LocalizedText;
    pressImage: string;
    teaserImage1: string;
    teaserImage2: string;
    footerTagline: LocalizedText;
  };
  catalog: {
    title: LocalizedText;
    intro: LocalizedText;
    specialTitle: LocalizedText;
    specialBody: LocalizedText;
    specialCta: LocalizedText;
    specialImage: string;
  };
  about: {
    title: LocalizedText;
    intro: LocalizedText;
    body: LocalizedText;
    portraitImage: string;
    highlights: SiteHighlight[];
  };
  contactPage: {
    title: LocalizedText;
    intro: LocalizedText;
    formNote: LocalizedText;
  };
  updatedAt: string;
};

export type SiteLang = "tr" | "en";

export function t(text: LocalizedText | undefined, lang: SiteLang): string {
  if (!text) return "";
  const v = lang === "en" ? text.en : text.tr;
  return (v || text.tr || text.en || "").trim();
}

export function emptyLocalized(tr = "", en = ""): LocalizedText {
  return { tr, en };
}
