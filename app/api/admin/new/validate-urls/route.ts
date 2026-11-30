import { NextRequest, NextResponse } from "next/server";
import { verifyAdminAuth } from "@/lib/admin-auth-server";
import { readArtworksFromFile } from "@/lib/artworks-io";
import { readNewCatalogConfig } from "@/lib/new-catalog-io";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ARTWORKS_BASE = process.env.NEXT_PUBLIC_IMAGES_BASE ?? "/artworks";

function isAbsoluteUrl(value: string): boolean {
  return /^https?:\/\//i.test(value);
}

function toPublicUrl(filename: string): string {
  return isAbsoluteUrl(filename) ? filename : `${ARTWORKS_BASE}/${filename}`;
}

async function checkUrlReachable(url: string, timeoutMs = 10000): Promise<boolean> {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), timeoutMs);
  const opts = {
    signal: controller.signal,
    cache: "no-store" as RequestCache,
    headers: { "User-Agent": "Mozilla/5.0 (compatible; NewCatalogValidate/1.0)" },
  };
  try {
    const headRes = await fetch(url, { ...opts, method: "HEAD" });
    clearTimeout(t);
    if (headRes.ok) return true;
    if (headRes.status === 405 || headRes.status === 403) {
      const getRes = await fetch(url, { ...opts, method: "GET" });
      return getRes.ok;
    }
    return false;
  } catch {
    clearTimeout(t);
    return false;
  }
}

type DeadItem = {
  id: string;
  titleTR: string;
  imageUrl: string;
  reason?: string;
  field?: "hero" | "image" | "thumbnail";
  category?: string;
};

export async function GET(request: NextRequest) {
  if (!(await verifyAdminAuth(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const catalog = await readNewCatalogConfig();
  const artworks = await readArtworksFromFile();
  const byId = new Map(artworks.map((a) => [a.id, a]));

  const baseUrl =
    process.env.URL ??
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null) ??
    process.env.NEXT_PUBLIC_APP_URL ??
    "http://localhost:3000";

  async function checkStoredUrl(
    stored: string
  ): Promise<{ ok: boolean; publicUrl: string }> {
    const publicUrl = toPublicUrl(stored);
    if (!stored.trim()) return { ok: false, publicUrl: "" };
    if (isAbsoluteUrl(stored)) {
      return { ok: await checkUrlReachable(publicUrl), publicUrl };
    }
    const fullUrl = publicUrl.startsWith("http")
      ? publicUrl
      : `${baseUrl}${publicUrl.startsWith("/") ? "" : "/"}${publicUrl}`;
    return { ok: await checkUrlReachable(fullUrl), publicUrl: fullUrl };
  }

  const dead: DeadItem[] = [];
  let okCount = 0;
  let checked = 0;

  // Kapak
  if (catalog.heroImage?.trim()) {
    checked += 1;
    const hero = await checkStoredUrl(catalog.heroImage);
    if (!hero.ok) {
      dead.push({
        id: "hero",
        titleTR: "Katalog kapak",
        imageUrl: hero.publicUrl || catalog.heroImage,
        field: "hero",
        reason: "Kapak fotoğrafı erişilemiyor",
      });
    } else {
      okCount += 1;
    }
  }

  const selectedIds = new Set<string>();
  for (const cat of catalog.categories) {
    for (const id of cat.selectedArtworkIds) selectedIds.add(id);
  }

  for (const id of Array.from(selectedIds)) {
    const item = byId.get(id);
    if (!item) {
      checked += 1;
      dead.push({
        id,
        titleTR: id,
        imageUrl: "",
        reason: "New Katalog’da seçili ama artworks kaydı yok",
      });
      continue;
    }

    const title = item.titleTR || item.titleEN || item.id;
    checked += 1;
    const main = await checkStoredUrl(item.filename);
    if (!main.ok) {
      dead.push({
        id: item.id,
        titleTR: title,
        imageUrl: main.publicUrl,
        field: "image",
        category: item.category,
        reason: "Ana görsel URL erişilemiyor",
      });
    } else {
      okCount += 1;
    }

    const thumbStored =
      typeof item.thumbnailFilename === "string" ? item.thumbnailFilename.trim() : "";
    if (thumbStored && thumbStored !== item.filename) {
      checked += 1;
      const thumb = await checkStoredUrl(thumbStored);
      if (!thumb.ok) {
        dead.push({
          id: item.id,
          titleTR: title,
          imageUrl: thumb.publicUrl,
          field: "thumbnail",
          category: item.category,
          reason: "Thumbnail URL erişilemiyor",
        });
      } else {
        okCount += 1;
      }
    }
  }

  return NextResponse.json({
    total: checked,
    selectedArtworks: selectedIds.size,
    ok: okCount,
    dead: dead.length,
    deadList: dead,
  });
}
