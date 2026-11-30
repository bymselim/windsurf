import { promises as fs } from "fs";
import path from "path";
import { kvGetJson, kvSetJson, isKvAvailable } from "./kv-adapter";
import {
  readCategoriesFromFile,
  writeCategoriesToFile,
} from "./categories-io";
import { readArtworksFromFile, type ArtworkJson } from "./artworks-io";
import {
  slugifyCategoryName,
  UNCATEGORIZED_CATEGORY_NAME,
  type NewCatalogPriceVariant,
  type NewCatalogCategory,
  type NewCatalogConfig,
  type NewCatalogPickerItem,
  type NewCatalogPublic,
  type NewCatalogPublicCategory,
  type NewCatalogWork,
} from "./new-catalog-types";

const DATA_JSON = path.join(process.cwd(), "lib", "data", "new-catalog.json");
const KV_KEY = "luxury_gallery:new_catalog";

const ARTWORKS_BASE = process.env.NEXT_PUBLIC_IMAGES_BASE ?? "/artworks";
const VIDEO_EXT = /\.(mp4|webm|mov|ogg)$/i;

function asString(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

function toPublicUrl(value: string): string {
  if (!value) return "";
  return /^https?:\/\//i.test(value) ? value : `${ARTWORKS_BASE}/${value}`;
}

function formatTRY(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "";
  return `${Math.round(n).toLocaleString("tr-TR")} ₺`;
}

function formatUSD(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "";
  return `$${Math.round(n).toLocaleString("en-US")}`;
}

function normalizeCategory(raw: unknown, index: number): NewCatalogCategory | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Record<string, unknown>;
  const name = asString(c.name).trim();
  if (!name) return null;
  const ids = Array.isArray(c.selectedArtworkIds)
    ? c.selectedArtworkIds
        .filter((x): x is string => typeof x === "string")
        .map((x) => x.trim())
        .filter(Boolean)
    : [];
  const variants = Array.isArray(c.priceVariants)
    ? c.priceVariants
        .filter(
          (v): v is NewCatalogPriceVariant =>
            Boolean(
              v &&
                typeof v === "object" &&
                typeof (v as { size?: unknown }).size === "string" &&
                typeof (v as { priceTRY?: unknown }).priceTRY === "number"
            )
        )
        .map((v) => ({
          size: String(v.size || "").trim(),
          sizeEN: typeof v.sizeEN === "string" ? v.sizeEN : undefined,
          priceTRY: Number(v.priceTRY) || 0,
          priceUSD: Number.isFinite(Number(v.priceUSD))
            ? Number(v.priceUSD)
            : undefined,
        }))
        .filter(
          (v) =>
            v.size &&
            (v.priceTRY > 0 ||
              (typeof v.priceUSD === "number" && v.priceUSD > 0))
        )
    : [];
  return {
    id: asString(c.id).trim() || slugifyCategoryName(name),
    name,
    enabled: c.enabled !== false,
    sortOrder:
      typeof c.sortOrder === "number" && Number.isFinite(c.sortOrder)
        ? c.sortOrder
        : index + 1,
    intro: asString(c.intro).trim(),
    // Sadece bu katalogda elle girilenler; galeri/artworks fiyatı kopyalanmaz.
    priceVariants: variants.length ? variants : undefined,
    selectedArtworkIds: Array.from(new Set(ids)),
  };
}

export function normalizeNewCatalog(raw: unknown): NewCatalogConfig | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Record<string, unknown>;
  const categories = Array.isArray(c.categories)
    ? c.categories
        .map((x, i) => normalizeCategory(x, i))
        .filter((x): x is NewCatalogCategory => Boolean(x))
        .sort((a, b) => a.sortOrder - b.sortOrder)
    : [];

  return {
    brand: asString(c.brand, "MELİKE SEVİNÇ").trim() || "MELİKE SEVİNÇ",
    subtitle: asString(c.subtitle, "SELECTED WORKS").trim(),
    years: asString(c.years).trim(),
    tagline: asString(c.tagline).trim(),
    intro: asString(c.intro).trim(),
    priceNote: asString(
      c.priceNote,
      "Farklı ölçüler ve renkler için talep edebilirsiniz. İstenilen her ölçü ve renk için talep oluşturabilirsiniz."
    ).trim(),
    heroImage: asString(c.heroImage).trim(),
    artistName: asString(c.artistName, "Melike Sevinç").trim(),
    artistRole: asString(c.artistRole, "Artist / Sculptor").trim(),
    website: asString(c.website, "https://www.melikesevinc.com").trim(),
    instagram: asString(
      c.instagram,
      "https://www.instagram.com/bymelikesevinc"
    ).trim(),
    categories,
    updatedAt: asString(c.updatedAt).trim() || new Date().toISOString(),
  };
}

function defaultConfig(categories: NewCatalogCategory[]): NewCatalogConfig {
  return {
    brand: "MELİKE SEVİNÇ",
    subtitle: "SELECTED WORKS",
    years: "2024 — 2026",
    tagline: "SCULPTURE · MIXED MEDIA · REAL SILVER",
    intro:
      "A curated selection from the studio collection. Browse by series and explore individual works.",
    priceNote:
      "Farklı ölçüler ve renkler için talep edebilirsiniz. İstenilen her ölçü ve renk için talep oluşturabilirsiniz.",
    heroImage: "",
    artistName: "Melike Sevinç",
    artistRole: "Artist / Sculptor",
    website: "https://www.melikesevinc.com",
    instagram: "https://www.instagram.com/bymelikesevinc",
    categories,
    updatedAt: new Date().toISOString(),
  };
}

async function readSeedFile(): Promise<NewCatalogConfig | null> {
  try {
    const data = await fs.readFile(DATA_JSON, "utf-8");
    return normalizeNewCatalog(JSON.parse(data));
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

/** Galeri kategorilerinde Uncategorized yoksa oluşturur. */
export async function ensureUncategorizedCategory(): Promise<void> {
  const cats = await readCategoriesFromFile();
  const exists = cats.some(
    (c) => c.name.trim().toLowerCase() === UNCATEGORIZED_CATEGORY_NAME.toLowerCase()
  );
  if (exists) return;
  cats.push({
    name: UNCATEGORIZED_CATEGORY_NAME,
    color: "#71717a",
    icon: "📁",
    order: 9999,
  });
  await writeCategoriesToFile(cats);
}

/** Galeri kategorilerinden /new kategorilerini üretir (seçimler korunur). */
export async function syncNewCatalogCategories(
  existing?: NewCatalogConfig | null
): Promise<NewCatalogConfig> {
  await ensureUncategorizedCategory();
  const galleryCats = await readCategoriesFromFile();
  const visible = galleryCats
    .filter((c) => !c.hidden)
    .slice()
    .sort((a, b) => {
      const aUnc =
        a.name.trim().toLowerCase() === UNCATEGORIZED_CATEGORY_NAME.toLowerCase();
      const bUnc =
        b.name.trim().toLowerCase() === UNCATEGORIZED_CATEGORY_NAME.toLowerCase();
      if (aUnc !== bUnc) return aUnc ? 1 : -1; // Uncategorized sonda
      return (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name, "tr");
    });

  const prevByName = new Map(
    (existing?.categories ?? []).map((c) => [c.name.toLowerCase(), c])
  );

  const categories: NewCatalogCategory[] = visible.map((g, index) => {
    const prev = prevByName.get(g.name.toLowerCase());
    return {
      id: prev?.id || slugifyCategoryName(g.name),
      name: g.name,
      enabled: prev?.enabled ?? true,
      sortOrder: prev?.sortOrder ?? index + 1,
      intro: prev?.intro ?? "",
      priceVariants: prev?.priceVariants,
      selectedArtworkIds: prev?.selectedArtworkIds ?? [],
    };
  });

  const base = existing
    ? { ...existing, categories, updatedAt: new Date().toISOString() }
    : defaultConfig(categories);

  return normalizeNewCatalog(base) ?? defaultConfig(categories);
}

export async function readNewCatalogConfig(): Promise<NewCatalogConfig> {
  try {
    const kvVal = await withTimeout(kvGetJson<NewCatalogConfig>(KV_KEY), 4000);
    const fromKv = normalizeNewCatalog(kvVal);
    if (fromKv && fromKv.categories.length) return fromKv;
  } catch {
    // fall through
  }

  const seed = await readSeedFile();
  if (seed && seed.categories.length) {
    void persistConfig(seed).catch(() => undefined);
    return seed;
  }

  const synced = await syncNewCatalogCategories(null);
  void persistConfig(synced).catch(() => undefined);
  return synced;
}

async function persistConfig(config: NewCatalogConfig): Promise<void> {
  if (await isKvAvailable()) {
    await withTimeout(kvSetJson(KV_KEY, config), 4000);
    return;
  }
  const dir = path.dirname(DATA_JSON);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(DATA_JSON, JSON.stringify(config, null, 2), "utf-8");
}

export async function writeNewCatalogConfig(
  catalog: NewCatalogConfig
): Promise<NewCatalogConfig> {
  const next = normalizeNewCatalog({
    ...catalog,
    updatedAt: new Date().toISOString(),
  });
  if (!next) throw new Error("Invalid catalog");
  await persistConfig(next);
  return next;
}

function artworkToWork(
  art: ArtworkJson,
  index: number,
  categoryName: string,
  categoryPriceVariants: NewCatalogPriceVariant[] | undefined,
  viewerGallery: "turkish" | "international"
): NewCatalogWork {
  const imageUrl = toPublicUrl(art.filename);
  const thumbnailUrl =
    typeof art.thumbnailFilename === "string" && art.thumbnailFilename.trim()
      ? toPublicUrl(art.thumbnailFilename)
      : "";
  const mediaType = VIDEO_EXT.test(art.filename) ? "video" : "image";
  const title =
    (art.titleTR || art.titleEN || art.category || "Untitled").trim() || "Untitled";

  // Fiyatlar SADECE /admin/new kategori priceVariants — eski artworks fiyatı ASLA kullanılmaz.
  const normalizedVariants = Array.isArray(categoryPriceVariants)
    ? categoryPriceVariants
        .map((v) => ({
          size: String(v.size || "").trim(),
          sizeEN: typeof v.sizeEN === "string" ? v.sizeEN : undefined,
          priceTRY: Number(v.priceTRY) || 0,
          priceUSD: Number.isFinite(Number(v.priceUSD))
            ? Number(v.priceUSD)
            : undefined,
        }))
        .filter(
          (v) =>
            v.size &&
            (v.priceTRY > 0 ||
              (typeof v.priceUSD === "number" && v.priceUSD > 0))
        )
    : [];

  const firstVariant = normalizedVariants[0];
  const priceTRYValue = firstVariant?.priceTRY ?? 0;
  const priceUSDValue =
    typeof firstVariant?.priceUSD === "number" && firstVariant.priceUSD > 0
      ? firstVariant.priceUSD
      : 0;

  return {
    id: art.id,
    artworkId: art.id,
    number: String(index + 1).padStart(2, "0"),
    title,
    year: "",
    category: categoryName || art.category,
    material: "",
    dimensions: (art.dimensionsCM || "").trim(),
    priceTR:
      viewerGallery === "international"
        ? ""
        : formatTRY(priceTRYValue),
    priceUSD:
      viewerGallery === "turkish" ? "" : formatUSD(priceUSDValue),
    priceVariants: normalizedVariants.length ? normalizedVariants : undefined,
    imageUrl,
    thumbnailUrl,
    mediaType,
    images: [imageUrl].filter(Boolean),
    sortOrder: index + 1,
  };
}

export async function buildNewCatalogPublic(
  viewerGallery: "turkish" | "international" = "turkish"
): Promise<NewCatalogPublic> {
  const config = await readNewCatalogConfig();
  const artworks = await readArtworksFromFile();
  const byId = new Map(artworks.map((a) => [a.id, a]));

  const categories: NewCatalogPublicCategory[] = config.categories
    .filter((c) => c.enabled)
    .map((c) => {
      const works = c.selectedArtworkIds
        .map((id, i) => {
          const art = byId.get(id);
          if (!art) return null;
          return artworkToWork(
            art,
            i,
            c.name,
            c.priceVariants,
            viewerGallery
          );
        })
        .filter((w): w is NewCatalogWork => Boolean(w));

      return {
        id: c.id,
        name: c.name,
        intro: c.intro,
        sortOrder: c.sortOrder,
        coverUrl: works[0]?.thumbnailUrl || works[0]?.imageUrl || "",
        workCount: works.length,
        works,
      };
    })
    .filter((c) => c.workCount > 0)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  return {
    brand: config.brand,
    subtitle: config.subtitle,
    years: config.years,
    tagline: config.tagline,
    intro: config.intro,
    priceNote: config.priceNote,
    heroImage: config.heroImage,
    artistName: config.artistName,
    artistRole: config.artistRole,
    website: config.website,
    instagram: config.instagram,
    viewerGallery,
    categories,
    updatedAt: config.updatedAt,
  };
}

/** Admin picker: bir kategorideki tüm galeri eserleri. */
export async function listArtworksForPicker(
  categoryName: string
): Promise<NewCatalogPickerItem[]> {
  const artworks = await readArtworksFromFile();
  const name = categoryName.trim().toLowerCase();
  return artworks
    .filter((a) => a.category.trim().toLowerCase() === name)
    .map((a) => {
      const imageUrl = toPublicUrl(a.filename);
      const thumbnailUrl =
        typeof a.thumbnailFilename === "string" && a.thumbnailFilename.trim()
          ? toPublicUrl(a.thumbnailFilename)
          : "";
      return {
        id: a.id,
        title: (a.titleTR || a.titleEN || a.category || a.id).trim(),
        imageUrl,
        thumbnailUrl,
        dimensions: a.dimensionsCM || "",
        // Admin picker’da eski katalog fiyatı gösterme — /new fiyatı ayrı yönetilir.
        priceTR: "",
        priceUSD: "",
        mediaType: (VIDEO_EXT.test(a.filename) ? "video" : "image") as
          | "image"
          | "video",
      };
    });
}
