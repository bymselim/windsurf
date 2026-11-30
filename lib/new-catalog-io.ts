import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { kvGetJson, kvSetJson, isKvAvailable } from "./kv-adapter";
import { readCategoriesFromFile } from "./categories-io";
import { readArtworksFromFile, type ArtworkJson } from "./artworks-io";
import {
  slugifyCategoryName,
  UNCATEGORIZED_CATEGORY_NAME,
  type NewCatalogPriceVariant,
  type NewCatalogCategory,
  type NewCatalogConfig,
  type NewCatalogItem,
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

function normalizePriceVariants(raw: unknown): NewCatalogPriceVariant[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const variants = raw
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
    );
  return variants.length ? variants : undefined;
}

function normalizeItem(raw: unknown): NewCatalogItem | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = asString(r.id).trim();
  const imageUrl = asString(r.imageUrl).trim();
  const categoryId = asString(r.categoryId).trim();
  if (!id || !imageUrl || !categoryId) return null;
  const mediaType =
    r.mediaType === "video" || VIDEO_EXT.test(imageUrl) ? "video" : "image";
  return {
    id,
    title: asString(r.title).trim() || "Untitled",
    imageUrl,
    thumbnailUrl: asString(r.thumbnailUrl).trim() || undefined,
    dimensions: asString(r.dimensions).trim() || undefined,
    mediaType,
    categoryId,
    sourceArtworkId: asString(r.sourceArtworkId).trim() || undefined,
  };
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
  return {
    id: asString(c.id).trim() || slugifyCategoryName(name),
    name,
    enabled: c.enabled !== false,
    sortOrder:
      typeof c.sortOrder === "number" && Number.isFinite(c.sortOrder)
        ? c.sortOrder
        : index + 1,
    intro: asString(c.intro).trim(),
    priceVariants: normalizePriceVariants(c.priceVariants),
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

  const items = Array.isArray(c.items)
    ? c.items
        .map((x) => normalizeItem(x))
        .filter((x): x is NewCatalogItem => Boolean(x))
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
    heroImage: (() => {
      const images = Array.isArray(c.heroImages)
        ? c.heroImages
            .filter((x): x is string => typeof x === "string")
            .map((x) => x.trim())
            .filter(Boolean)
        : [];
      const single = asString(c.heroImage).trim();
      if (images.length) return images[0];
      return single;
    })(),
    heroImages: (() => {
      const images = Array.isArray(c.heroImages)
        ? c.heroImages
            .filter((x): x is string => typeof x === "string")
            .map((x) => x.trim())
            .filter(Boolean)
        : [];
      const single = asString(c.heroImage).trim();
      if (images.length) return Array.from(new Set(images));
      return single ? [single] : [];
    })(),
    artistName: asString(c.artistName, "Melike Sevinç").trim(),
    artistRole: asString(c.artistRole, "Artist / Sculptor").trim(),
    website: asString(c.website, "https://www.melikesevinc.com").trim(),
    instagram: asString(
      c.instagram,
      "https://www.instagram.com/bymelikesevinc"
    ).trim(),
    items,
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
    heroImages: [],
    artistName: "Melike Sevinç",
    artistRole: "Artist / Sculptor",
    website: "https://www.melikesevinc.com",
    instagram: "https://www.instagram.com/bymelikesevinc",
    items: [],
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

function artworkToItem(art: ArtworkJson, categoryId: string): NewCatalogItem {
  const imageUrl = toPublicUrl(art.filename);
  const thumbnailUrl =
    typeof art.thumbnailFilename === "string" && art.thumbnailFilename.trim()
      ? toPublicUrl(art.thumbnailFilename)
      : undefined;
  return {
    id: art.id,
    title: (art.titleTR || art.titleEN || art.category || "Untitled").trim() || "Untitled",
    imageUrl,
    thumbnailUrl,
    dimensions: (art.dimensionsCM || "").trim() || undefined,
    mediaType: VIDEO_EXT.test(art.filename) || VIDEO_EXT.test(imageUrl) ? "video" : "image",
    categoryId,
    sourceArtworkId: art.id,
  };
}

/** New Katalog içinde Uncategorized yoksa ekler (artworks’e dokunmaz). */
export function ensureUncategorizedInCatalog(
  config: NewCatalogConfig
): NewCatalogConfig {
  const exists = config.categories.some(
    (c) => c.name.trim().toLowerCase() === UNCATEGORIZED_CATEGORY_NAME.toLowerCase()
  );
  if (exists) return config;
  const next: NewCatalogCategory = {
    id: "uncategorized",
    name: UNCATEGORIZED_CATEGORY_NAME,
    enabled: true,
    sortOrder: (config.categories.length || 0) + 1,
    intro: "",
    selectedArtworkIds: [],
  };
  return {
    ...config,
    categories: [...config.categories, next],
  };
}

/**
 * Seçili ama items’ta olmayan id’leri artworks’ten bir kez kopyalar.
 * Mevcut item title’larına dokunmaz.
 */
export async function hydrateMissingSelectedItems(
  config: NewCatalogConfig
): Promise<{ config: NewCatalogConfig; changed: boolean }> {
  const items = [...(config.items ?? [])];
  const byId = new Map(items.map((i) => [i.id, i]));
  const missing: Array<{ id: string; categoryId: string }> = [];
  for (const cat of config.categories) {
    for (const id of cat.selectedArtworkIds) {
      if (!byId.has(id)) missing.push({ id, categoryId: cat.id });
    }
  }
  if (missing.length === 0) {
    return { config, changed: false };
  }

  const artworks = await readArtworksFromFile();
  const artById = new Map(artworks.map((a) => [a.id, a]));
  let changed = false;
  for (const m of missing) {
    const art = artById.get(m.id);
    if (!art) continue;
    const item = artworkToItem(art, m.categoryId);
    items.push(item);
    byId.set(item.id, item);
    changed = true;
  }
  if (!changed) return { config, changed: false };
  const next = normalizeNewCatalog({ ...config, items });
  return { config: next ?? { ...config, items }, changed: true };
}

/**
 * Artworks + galeri kategorilerinden New Katalog’a one-way içe aktarım.
 * Var olan kategori adlarını / item title’larını ezmez.
 */
export async function importArtworksIntoNewCatalog(
  existing: NewCatalogConfig
): Promise<NewCatalogConfig> {
  const config = ensureUncategorizedInCatalog(existing);
  const galleryCats = await readCategoriesFromFile();
  const artworks = await readArtworksFromFile();

  const categories = [...config.categories];
  const catByName = new Map(
    categories.map((c) => [c.name.trim().toLowerCase(), c] as const)
  );

  const visible = galleryCats
    .filter((c) => !c.hidden)
    .slice()
    .sort((a, b) => {
      const aUnc =
        a.name.trim().toLowerCase() === UNCATEGORIZED_CATEGORY_NAME.toLowerCase();
      const bUnc =
        b.name.trim().toLowerCase() === UNCATEGORIZED_CATEGORY_NAME.toLowerCase();
      if (aUnc !== bUnc) return aUnc ? 1 : -1;
      return (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name, "tr");
    });

  for (const g of visible) {
    const key = g.name.trim().toLowerCase();
    if (catByName.has(key)) continue;
    const neu: NewCatalogCategory = {
      id: `${slugifyCategoryName(g.name)}-${randomUUID().slice(0, 6)}`,
      name: g.name,
      enabled: true,
      sortOrder: categories.length + 1,
      intro: "",
      selectedArtworkIds: [],
    };
    categories.push(neu);
    catByName.set(key, neu);
  }

  const unc =
    catByName.get(UNCATEGORIZED_CATEGORY_NAME.toLowerCase()) ||
    categories.find(
      (c) =>
        c.name.trim().toLowerCase() === UNCATEGORIZED_CATEGORY_NAME.toLowerCase()
    );

  const items = [...(config.items ?? [])];
  const itemById = new Map(items.map((i) => [i.id, i]));

  for (const art of artworks) {
    if (itemById.has(art.id)) continue;
    const cat =
      catByName.get(art.category.trim().toLowerCase()) || unc || categories[0];
    if (!cat) continue;
    const item = artworkToItem(art, cat.id);
    items.push(item);
    itemById.set(item.id, item);
  }

  const next = normalizeNewCatalog({
    ...config,
    categories: categories.map((c, i) => ({ ...c, sortOrder: c.sortOrder || i + 1 })),
    items,
    updatedAt: new Date().toISOString(),
  });
  return next ?? { ...config, categories, items };
}

/** @deprecated importArtworksIntoNewCatalog kullan; geriye uyumluluk. */
export async function syncNewCatalogCategories(
  existing?: NewCatalogConfig | null
): Promise<NewCatalogConfig> {
  const base = existing ?? defaultConfig([]);
  return importArtworksIntoNewCatalog(base);
}

export async function readNewCatalogConfig(): Promise<NewCatalogConfig> {
  let config: NewCatalogConfig | null = null;
  try {
    const kvVal = await withTimeout(kvGetJson<NewCatalogConfig>(KV_KEY), 4000);
    config = normalizeNewCatalog(kvVal);
  } catch {
    // fall through
  }

  if (!config || (!config.categories.length && !config.items.length)) {
    const seed = await readSeedFile();
    if (seed) config = seed;
  }

  if (!config) {
    config = defaultConfig([]);
  }

  config = ensureUncategorizedInCatalog(config);
  const hydrated = await hydrateMissingSelectedItems(config);
  config = hydrated.config;

  if (hydrated.changed || !config.categories.length) {
    void persistConfig(config).catch(() => undefined);
  }

  return config;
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

function itemToWork(
  item: NewCatalogItem,
  index: number,
  categoryName: string,
  categoryPriceVariants: NewCatalogPriceVariant[] | undefined,
  viewerGallery: "turkish" | "international"
): NewCatalogWork {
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

  const imageUrl = toPublicUrl(item.imageUrl);
  const thumbnailUrl = item.thumbnailUrl
    ? toPublicUrl(item.thumbnailUrl)
    : "";

  return {
    id: item.id,
    artworkId: item.sourceArtworkId || item.id,
    number: String(index + 1).padStart(2, "0"),
    title: item.title || "Untitled",
    year: "",
    category: categoryName,
    material: "",
    dimensions: (item.dimensions || "").trim(),
    priceTR:
      viewerGallery === "international" ? "" : formatTRY(priceTRYValue),
    priceUSD: viewerGallery === "turkish" ? "" : formatUSD(priceUSDValue),
    priceVariants: normalizedVariants.length ? normalizedVariants : undefined,
    imageUrl,
    thumbnailUrl,
    mediaType: item.mediaType,
    images: [imageUrl].filter(Boolean),
    sortOrder: index + 1,
  };
}

export async function buildNewCatalogPublic(
  viewerGallery: "turkish" | "international" = "turkish"
): Promise<NewCatalogPublic> {
  const config = await readNewCatalogConfig();
  const byId = new Map(config.items.map((i) => [i.id, i]));

  const categories: NewCatalogPublicCategory[] = config.categories
    .filter((c) => c.enabled)
    .map((c) => {
      const works = c.selectedArtworkIds
        .map((id, i) => {
          const item = byId.get(id);
          if (!item) return null;
          return itemToWork(item, i, c.name, c.priceVariants, viewerGallery);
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
    heroImage: config.heroImages[0] || config.heroImage || "",
    heroImages: config.heroImages?.length
      ? config.heroImages
      : config.heroImage
        ? [config.heroImage]
        : [],
    artistName: config.artistName,
    artistRole: config.artistRole,
    website: config.website,
    instagram: config.instagram,
    viewerGallery,
    categories,
    updatedAt: config.updatedAt,
  };
}

/** Admin picker: kategorideki New Katalog öğeleri. */
export function listItemsForCategory(
  config: NewCatalogConfig,
  categoryId: string
): NewCatalogPickerItem[] {
  return (config.items ?? [])
    .filter((i) => i.categoryId === categoryId)
    .map((i) => ({
      id: i.id,
      title: i.title || "Untitled",
      imageUrl: toPublicUrl(i.imageUrl),
      thumbnailUrl: i.thumbnailUrl ? toPublicUrl(i.thumbnailUrl) : "",
      dimensions: i.dimensions || "",
      priceTR: "",
      priceUSD: "",
      mediaType: i.mediaType,
    }));
}

/** @deprecated listItemsForCategory — artworks bağımlılığı kaldırıldı. */
export async function listArtworksForPicker(
  categoryName: string
): Promise<NewCatalogPickerItem[]> {
  const config = await readNewCatalogConfig();
  const cat = config.categories.find(
    (c) => c.name.trim().toLowerCase() === categoryName.trim().toLowerCase()
  );
  if (!cat) return [];
  return listItemsForCategory(config, cat.id);
}
