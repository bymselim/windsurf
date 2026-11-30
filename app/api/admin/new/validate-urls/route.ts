import { NextRequest, NextResponse } from "next/server";
import { verifyAdminAuth } from "@/lib/admin-auth-server";
import {
  hydrateMissingSelectedItems,
  readNewCatalogConfig,
} from "@/lib/new-catalog-io";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const runtime = "nodejs";

const ARTWORKS_BASE = process.env.NEXT_PUBLIC_IMAGES_BASE ?? "/artworks";

function isAbsoluteUrl(value: string): boolean {
  return /^https?:\/\//i.test(value);
}

function toPublicUrl(filename: string): string {
  return isAbsoluteUrl(filename) ? filename : `${ARTWORKS_BASE}/${filename}`;
}

async function checkUrlReachable(url: string, timeoutMs = 8000): Promise<boolean> {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), timeoutMs);
  const opts = {
    signal: controller.signal,
    cache: "no-store" as RequestCache,
    headers: { "User-Agent": "Mozilla/5.0 (compatible; NewCatalogValidate/1.0)" },
  };
  try {
    const headRes = await fetch(url, { ...opts, method: "HEAD" });
    if (headRes.ok) {
      clearTimeout(t);
      return true;
    }
    if (headRes.status === 405 || headRes.status === 403 || headRes.status === 400) {
      const getRes = await fetch(url, { ...opts, method: "GET" });
      clearTimeout(t);
      return getRes.ok;
    }
    clearTimeout(t);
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

  try {
    let catalog = await readNewCatalogConfig();
    const hydrated = await hydrateMissingSelectedItems(catalog);
    catalog = hydrated.config;

    const items = Array.isArray(catalog.items) ? catalog.items : [];
    const byId = new Map(items.map((i) => [i.id, i]));
    const catNameById = new Map(catalog.categories.map((c) => [c.id, c.name]));

    const baseUrl =
      process.env.URL ??
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null) ??
      process.env.NEXT_PUBLIC_APP_URL ??
      "http://localhost:3000";

    const checkStoredUrl = async (
      stored: string
    ): Promise<{ ok: boolean; publicUrl: string }> => {
      const publicUrl = toPublicUrl(stored);
      if (!stored.trim()) return { ok: false, publicUrl: "" };
      if (isAbsoluteUrl(stored)) {
        return { ok: await checkUrlReachable(publicUrl), publicUrl };
      }
      const fullUrl = publicUrl.startsWith("http")
        ? publicUrl
        : `${baseUrl}${publicUrl.startsWith("/") ? "" : "/"}${publicUrl}`;
      return { ok: await checkUrlReachable(fullUrl), publicUrl: fullUrl };
    };

    const dead: DeadItem[] = [];
    let okCount = 0;
    let checked = 0;

    const heroes = catalog.heroImages?.length
      ? catalog.heroImages
      : catalog.heroImage
        ? [catalog.heroImage]
        : [];

    for (let hi = 0; hi < heroes.length; hi++) {
      const heroUrl = heroes[hi];
      checked += 1;
      const hero = await checkStoredUrl(heroUrl);
      if (!hero.ok) {
        dead.push({
          id: `hero-${hi}`,
          titleTR: `Katalog kapak #${hi + 1}`,
          imageUrl: hero.publicUrl || heroUrl,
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
          reason: "Seçili ama New Katalog items kaydı yok — Artworks’ten içe aktar",
        });
        continue;
      }

      const title = item.title || item.id;
      const catName = catNameById.get(item.categoryId);
      checked += 1;
      const main = await checkStoredUrl(item.imageUrl);
      if (!main.ok) {
        dead.push({
          id: item.id,
          titleTR: title,
          imageUrl: main.publicUrl,
          field: "image",
          category: catName,
          reason: "Ana görsel URL erişilemiyor",
        });
      } else {
        okCount += 1;
      }

      const thumbStored = (item.thumbnailUrl || "").trim();
      if (thumbStored && thumbStored !== item.imageUrl) {
        checked += 1;
        const thumb = await checkStoredUrl(thumbStored);
        if (!thumb.ok) {
          dead.push({
            id: item.id,
            titleTR: title,
            imageUrl: thumb.publicUrl,
            field: "thumbnail",
            category: catName,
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
  } catch (e) {
    return NextResponse.json(
      {
        error:
          e instanceof Error
            ? `Link kontrolü hata: ${e.message}`
            : "Link kontrolü başarısız",
        total: 0,
        ok: 0,
        dead: 0,
        deadList: [],
      },
      { status: 500 }
    );
  }
}
