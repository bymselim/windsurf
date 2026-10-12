import { promises as fs } from "fs";
import path from "path";
import { kvGetJson, kvSetJson, isKvAvailable } from "./kv-adapter";
import type { LocalizedText, SiteContent, SiteHighlight } from "./site-content-types";
import { emptyLocalized } from "./site-content-types";

const DATA_JSON = path.join(process.cwd(), "lib", "data", "site-content.json");
const KV_KEY = "luxury_gallery:site_content";

function asString(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

function asLocalized(v: unknown, fallbackTr = "", fallbackEn = ""): LocalizedText {
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return {
      tr: asString(o.tr, fallbackTr),
      en: asString(o.en, fallbackEn || fallbackTr),
    };
  }
  if (typeof v === "string" && v.trim()) {
    return { tr: v, en: v };
  }
  return emptyLocalized(fallbackTr, fallbackEn || fallbackTr);
}

function normalizeHighlight(raw: unknown, index: number): SiteHighlight | null {
  if (!raw || typeof raw !== "object") return null;
  const h = raw as Record<string, unknown>;
  const id = asString(h.id) || `highlight-${index + 1}`;
  return {
    id,
    title: asLocalized(h.title),
    body: asLocalized(h.body),
    imageUrl: asString(h.imageUrl).trim(),
  };
}

export function normalizeSiteContent(raw: unknown): SiteContent | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Record<string, unknown>;
  const contact = (c.contact && typeof c.contact === "object"
    ? (c.contact as Record<string, unknown>)
    : {}) as Record<string, unknown>;
  const home = (c.home && typeof c.home === "object"
    ? (c.home as Record<string, unknown>)
    : {}) as Record<string, unknown>;
  const catalog = (c.catalog && typeof c.catalog === "object"
    ? (c.catalog as Record<string, unknown>)
    : {}) as Record<string, unknown>;
  const about = (c.about && typeof c.about === "object"
    ? (c.about as Record<string, unknown>)
    : {}) as Record<string, unknown>;
  const contactPage = (c.contactPage && typeof c.contactPage === "object"
    ? (c.contactPage as Record<string, unknown>)
    : {}) as Record<string, unknown>;

  const highlights = Array.isArray(about.highlights)
    ? about.highlights
        .map((h, i) => normalizeHighlight(h, i))
        .filter((h): h is SiteHighlight => Boolean(h))
    : [];

  return {
    brand: asString(c.brand, "Melike SEVİNÇ").trim() || "Melike SEVİNÇ",
    contact: {
      email: asString(contact.email, "melike@melikesevinc.com").trim(),
      phone: asString(contact.phone, "+90 850 532 7262").trim(),
      whatsapp: asString(contact.whatsapp, "908505327262").trim(),
      instagram: asString(contact.instagram, "bymelikesevinc").trim(),
      instagramUrl: asString(
        contact.instagramUrl,
        "https://www.instagram.com/bymelikesevinc"
      ).trim(),
      address: asString(contact.address).trim(),
    },
    home: {
      heroTitle: asLocalized(
        home.heroTitle,
        "Art Shapes Another Reality",
        "Art Shapes Another Reality"
      ),
      heroSubtitle: asLocalized(home.heroSubtitle),
      heroCta: asLocalized(home.heroCta, "Eserleri Keşfet", "Discover Works"),
      heroImage: asString(home.heroImage).trim(),
      pressLabel: asLocalized(home.pressLabel, "VOGUE'da", "In VOGUE"),
      pressBody: asLocalized(home.pressBody),
      pressImage: asString(home.pressImage).trim(),
      teaserImage1: asString(home.teaserImage1).trim(),
      teaserImage2: asString(home.teaserImage2).trim(),
      footerTagline: asLocalized(
        home.footerTagline,
        "More than Sculpture",
        "More than Sculpture"
      ),
    },
    catalog: {
      title: asLocalized(catalog.title, "Koleksiyonlar", "Collections"),
      intro: asLocalized(catalog.intro),
      specialTitle: asLocalized(catalog.specialTitle, "Özel Projeler", "Special Projects"),
      specialBody: asLocalized(catalog.specialBody),
      specialCta: asLocalized(catalog.specialCta, "İletişime Geç", "Get in Touch"),
      specialImage: asString(catalog.specialImage).trim(),
    },
    about: {
      title: asLocalized(about.title, "Ben Kimim?", "About Me"),
      intro: asLocalized(about.intro),
      body: asLocalized(about.body),
      portraitImage: asString(about.portraitImage).trim(),
      highlights,
    },
    contactPage: {
      title: asLocalized(contactPage.title, "İletişim", "Contact"),
      intro: asLocalized(contactPage.intro),
      formNote: asLocalized(contactPage.formNote),
    },
    updatedAt: asString(c.updatedAt).trim() || new Date().toISOString(),
  };
}

async function readSeedFile(): Promise<SiteContent | null> {
  try {
    const data = await fs.readFile(DATA_JSON, "utf-8");
    return normalizeSiteContent(JSON.parse(data));
  } catch {
    return null;
  }
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function emptySiteContent(): SiteContent {
  return normalizeSiteContent({})!;
}

export async function readSiteContent(): Promise<SiteContent> {
  try {
    const kvVal = await withTimeout(kvGetJson<SiteContent>(KV_KEY), 4000);
    const fromKv = normalizeSiteContent(kvVal);
    if (fromKv) return fromKv;
  } catch {
    // KV yok / zaman aşımı — seed
  }

  const seed = await readSeedFile();
  if (seed) {
    void (async () => {
      try {
        if (await isKvAvailable()) {
          await withTimeout(kvSetJson(KV_KEY, seed), 4000);
        }
      } catch {
        /* ignore */
      }
    })();
    return seed;
  }

  return emptySiteContent();
}

export async function writeSiteContent(content: SiteContent): Promise<SiteContent> {
  const next = normalizeSiteContent({
    ...content,
    updatedAt: new Date().toISOString(),
  });
  if (!next) throw new Error("Invalid site content payload");

  if (await isKvAvailable()) {
    await kvSetJson(KV_KEY, next);
  } else {
    const dir = path.dirname(DATA_JSON);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(DATA_JSON, JSON.stringify(next, null, 2), "utf-8");
  }
  return next;
}
