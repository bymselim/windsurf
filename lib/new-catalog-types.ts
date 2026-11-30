/** /new seçmeli katalog — kendi medya öğeleriyle bağımsız CMS. */

/** Galeri + /new ortak etiket: kategorisiz yüklemeler. */
export const UNCATEGORIZED_CATEGORY_NAME = "Uncategorized";

/** New Katalog’a ait medya kaydı (artworks’ten bağımsız). */
export type NewCatalogItem = {
  id: string;
  title: string;
  imageUrl: string;
  thumbnailUrl?: string;
  dimensions?: string;
  mediaType: "image" | "video";
  /** Hangi New Katalog kategorisine ait (picker / yükleme). */
  categoryId: string;
  /** İçe aktarım izi; runtime bağımlılık değil. */
  sourceArtworkId?: string;
};

export type NewCatalogCategory = {
  id: string;
  /** New Katalog kategori adı (serbestçe değiştirilebilir). */
  name: string;
  enabled: boolean;
  sortOrder: number;
  intro: string;
  /** Bu kategori için /new fiyat listesi varyantları (opsiyonel). */
  priceVariants?: NewCatalogPriceVariant[];
  /**
   * Seçili öğe id'leri — sıra = gösterim sırası.
   * İlk eleman kapak / ilk fotoğraf (heroImage yoksa).
   * Alan adı geriye uyumluluk için selectedArtworkIds.
   */
  selectedArtworkIds: string[];
};

export type NewCatalogPriceVariant = {
  size: string;
  sizeEN?: string;
  priceTRY: number;
  priceUSD?: number;
};

export type NewCatalogConfig = {
  brand: string;
  subtitle: string;
  years: string;
  tagline: string;
  intro: string;
  /** /new fiyat alanı açıklaması */
  priceNote: string;
  /**
   * Geriye uyumluluk: tek kapak.
   * Tercihen `heroImages` kullan; yoksa buradan türetilir.
   */
  heroImage: string;
  /** Katalog kapak fotoğrafları — /new her girişte birini rastgele gösterir. */
  heroImages: string[];
  artistName: string;
  artistRole: string;
  website: string;
  instagram: string;
  /** Tüm medya öğeleri (kategori bağımsız kütüphane). */
  items: NewCatalogItem[];
  categories: NewCatalogCategory[];
  updatedAt: string;
};

/** Public API'de resolve edilmiş eser. */
export type NewCatalogWork = {
  id: string;
  artworkId: string;
  number: string;
  title: string;
  year: string;
  category: string;
  material: string;
  dimensions: string;
  priceTR: string;
  priceUSD: string;
  priceVariants?: NewCatalogPriceVariant[];
  imageUrl: string;
  thumbnailUrl: string;
  mediaType: "image" | "video";
  images: string[];
  sortOrder: number;
};

export type NewCatalogPublicCategory = {
  id: string;
  name: string;
  intro: string;
  sortOrder: number;
  coverUrl: string;
  workCount: number;
  works: NewCatalogWork[];
};

export type NewCatalogPublic = {
  brand: string;
  subtitle: string;
  years: string;
  tagline: string;
  intro: string;
  priceNote: string;
  /** Bu istek/oturum için seçilmiş tek kapak (geriye uyumluluk). */
  heroImage: string;
  /** Tüm kapak adayları — istemci her girişte rastgele seçebilir. */
  heroImages: string[];
  artistName: string;
  artistRole: string;
  website: string;
  instagram: string;
  /** Session galerisine göre fiyat gösterim modu. */
  viewerGallery?: "turkish" | "international";
  categories: NewCatalogPublicCategory[];
  updatedAt: string;
};

export function slugifyCategoryName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9ğüşıöç\s-]/gi, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || "category";
}

/** Admin picker satırı (client-safe tip). */
export type NewCatalogPickerItem = {
  id: string;
  title: string;
  imageUrl: string;
  thumbnailUrl: string;
  dimensions: string;
  priceTR: string;
  priceUSD: string;
  mediaType: "image" | "video";
};
