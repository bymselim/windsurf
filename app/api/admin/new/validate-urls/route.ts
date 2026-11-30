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
const CONCURRENCY = 6;

function isAbsoluteUrl(value: string): boolean {
  return /^https?:\/\//i.test(value);
}

function toPublicUrl(filename: string): string {
  return isAbsoluteUrl(filename) ? filename : `${ARTWORKS_BASE}/${filename}`;
}

async function checkUrlReachable(url: string, timeoutMs = 10000): Promise<boolean> {
  if (!url.trim()) return false;
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), timeoutMs);
  const headers = {
    "User-Agent": "Mozilla/5.0 (compatible; NewCatalogValidate/1.1)",
    // R2 / CDN bazen HEAD’i reddeder; GET Range daha güvenilir
    Range: "bytes=0-0",
  };
  const opts = {
    signal: controller.signal,
    cache: "no-store" as RequestCache,
    headers,
    redirect: "follow" as RequestRedirect,
  };

  try {
    // Önce GET (Range) — birçok object storage HEAD’e 403/400 verir
    const getRes = await fetch(url, { ...opts, method: "GET" });
    if (getRes.ok || getRes.status === 206 || getRes.status === 416) {
      clearTimeout(t);
      // Body’yi tüketme — abort ile bağlantıyı bırak
      try {
        getRes.body?.cancel();
      } catch {
        /* ignore */
      }
      return true;
    }
    // Range desteklenmiyorsa düz GET dene
    if (getRes.status === 400 || getRes.status === 405 || getRes.status === 501) {
      const full = await fetch(url, {
        signal: controller.signal,
        cache: "no-store",
        headers: { "User-Agent": headers["User-Agent"] },
        method: "GET",
        redirect: "follow",
      });
      clearTimeout(t);
      try {
        full.body?.cancel();
      } catch {
        /* ignore */
      }
      return full.ok;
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

type CheckJob = {
  id: string;
  titleTR: string;
  stored: string;
  field: "hero" | "image" | "thumbnail";
  category?: string;
};

async function mapPool<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  }
  const workers = Array.from(
    { length: Math.min(concurrency, Math.max(1, items.length)) },
    () => worker()
  );
  await Promise.all(workers);
  return results;
}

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

    const resolvePublic = (stored: string): string => {
      const publicUrl = toPublicUrl(stored);
      if (!stored.trim()) return "";
      if (isAbsoluteUrl(stored) || publicUrl.startsWith("http")) return publicUrl;
      return `${baseUrl}${publicUrl.startsWith("/") ? "" : "/"}${publicUrl}`;
    };

    const jobs: CheckJob[] = [];
    const deadMissing: DeadItem[] = [];

    const heroes = catalog.heroImages?.length
      ? catalog.heroImages
      : catalog.heroImage
        ? [catalog.heroImage]
        : [];

    heroes.forEach((heroUrl, hi) => {
      jobs.push({
        id: `hero-${hi}`,
        titleTR: `Katalog kapak #${hi + 1}`,
        stored: heroUrl,
        field: "hero",
      });
    });

    const selectedIds = new Set<string>();
    for (const cat of catalog.categories) {
      for (const id of cat.selectedArtworkIds) selectedIds.add(id);
    }

    // Tüm New Katalog items + seçili olup items’ta olmayanlar
    const idsToCheck = new Set<string>([
      ...items.map((i) => i.id),
      ...Array.from(selectedIds),
    ]);

    for (const id of Array.from(idsToCheck)) {
      const item = byId.get(id);
      if (!item) {
        deadMissing.push({
          id,
          titleTR: id,
          imageUrl: "",
          reason:
            "Seçili ama New Katalog items kaydı yok — Artworks’ten içe aktar",
        });
        continue;
      }
      const catName = catNameById.get(item.categoryId);
      const title = item.title || item.id;
      jobs.push({
        id: item.id,
        titleTR: title,
        stored: item.imageUrl,
        field: "image",
        category: catName,
      });
      const thumb = (item.thumbnailUrl || "").trim();
      if (thumb && thumb !== item.imageUrl) {
        jobs.push({
          id: item.id,
          titleTR: title,
          stored: thumb,
          field: "thumbnail",
          category: catName,
        });
      }
    }

    const jobResults = await mapPool(jobs, CONCURRENCY, async (job) => {
      const publicUrl = resolvePublic(job.stored);
      const ok = publicUrl ? await checkUrlReachable(publicUrl) : false;
      return { job, publicUrl, ok };
    });

    const dead: DeadItem[] = [...deadMissing];
    let okCount = 0;
    for (const r of jobResults) {
      if (r.ok) {
        okCount += 1;
        continue;
      }
      dead.push({
        id: r.job.id,
        titleTR: r.job.titleTR,
        imageUrl: r.publicUrl || r.job.stored,
        field: r.job.field,
        category: r.job.category,
        reason:
          r.job.field === "hero"
            ? "Kapak fotoğrafı erişilemiyor"
            : r.job.field === "thumbnail"
              ? "Thumbnail URL erişilemiyor"
              : "Ana görsel URL erişilemiyor",
      });
    }

    const total = jobs.length + deadMissing.length;

    return NextResponse.json({
      total,
      itemCount: items.length,
      selectedArtworks: selectedIds.size,
      heroCount: heroes.length,
      ok: okCount,
      dead: dead.length,
      deadList: dead,
    });
  } catch (e) {
    console.error("[admin/new/validate-urls]", e);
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
