"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ADMIN_LOGIN_PATH,
  adminFetch,
  alertUnlessAdminAuthError,
  verifyAdminSession,
} from "@/lib/admin-auth-client";
import type {
  NewCatalogCategory,
  NewCatalogConfig,
  NewCatalogPickerItem,
  NewCatalogPriceVariant,
} from "@/lib/new-catalog-types";
import { slugifyCategoryName } from "@/lib/new-catalog-types";
import { displayMediaSrc, isVideoUrl } from "@/lib/tanidikalan-media";
import {
  applyPercentWithRoundingTry,
  applyPercentWithRoundingUsd,
} from "@/lib/category-pricing";

export default function AdminNewCatalogPage() {
  const router = useRouter();
  const [auth, setAuth] = useState<boolean | null>(null);
  const [catalog, setCatalog] = useState<NewCatalogConfig | null>(null);
  const [activeCatId, setActiveCatId] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [message, setMessage] = useState("");
  const [loadError, setLoadError] = useState("");
  const [pricePercent, setPricePercent] = useState("");
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [heroUploading, setHeroUploading] = useState(false);
  const [validateLoading, setValidateLoading] = useState(false);
  const [validateResult, setValidateResult] = useState<{
    total: number;
    selectedArtworks?: number;
    ok: number;
    dead: number;
    deadList: Array<{
      id: string;
      titleTR: string;
      imageUrl: string;
      reason?: string;
      field?: string;
      category?: string;
    }>;
  } | null>(null);
  const [openPriceList, setOpenPriceList] = useState(false);
  const [openHero, setOpenHero] = useState(false);
  const [openPageTexts, setOpenPageTexts] = useState(false);
  const [openCategoryPhotos, setOpenCategoryPhotos] = useState(false);
  const [moveItemId, setMoveItemId] = useState<string | null>(null);
  const UPLOAD_BATCH = 3;

  const activeCat = useMemo(
    () => catalog?.categories.find((c) => c.id === activeCatId) || null,
    [catalog, activeCatId]
  );

  const selectedSet = useMemo(
    () => new Set(activeCat?.selectedArtworkIds ?? []),
    [activeCat]
  );

  /** Bu kategorideki New Katalog öğeleri — seçili sıra (kapak önce), sonra yeniler. */
  const picker: NewCatalogPickerItem[] = useMemo(() => {
    if (!catalog || !activeCat) return [];
    const toPicker = (i: (typeof catalog.items)[number]): NewCatalogPickerItem => ({
      id: i.id,
      title: i.title || "Untitled",
      imageUrl: i.imageUrl,
      thumbnailUrl: i.thumbnailUrl || "",
      dimensions: i.dimensions || "",
      priceTR: "",
      priceUSD: "",
      mediaType: i.mediaType,
    });
    const inCat = (catalog.items ?? []).filter(
      (i) => i.categoryId === activeCat.id
    );
    const byId = new Map(inCat.map((i) => [i.id, i]));
    const ordered: NewCatalogPickerItem[] = [];
    const seen = new Set<string>();
    for (const id of activeCat.selectedArtworkIds) {
      const item = byId.get(id);
      if (!item) continue;
      ordered.push(toPicker(item));
      seen.add(id);
    }
    for (const item of inCat) {
      if (seen.has(item.id)) continue;
      ordered.push(toPicker(item));
    }
    return ordered;
  }, [catalog, activeCat]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const ok = await verifyAdminSession();
      if (!cancelled) setAuth(ok);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (auth === false) router.replace(ADMIN_LOGIN_PATH);
  }, [auth, router]);

  const loadCatalog = useCallback(async () => {
    setLoadError("");
    try {
      const res = await adminFetch("/api/admin/new");
      const data = (await res.json()) as NewCatalogConfig;
      setCatalog({
        ...data,
        items: Array.isArray(data.items) ? data.items : [],
        heroImages: Array.isArray(data.heroImages)
          ? data.heroImages
          : data.heroImage
            ? [data.heroImage]
            : [],
      });
      setActiveCatId((prev) => prev || data.categories[0]?.id || "");
    } catch (e) {
      alertUnlessAdminAuthError(e, "Katalog yüklenemedi");
      setLoadError(e instanceof Error ? e.message : "Katalog yüklenemedi");
    }
  }, []);

  const validateImageUrls = useCallback(async () => {
    setValidateLoading(true);
    setValidateResult(null);
    setMessage("Linkler kontrol ediliyor…");
    try {
      const res = await adminFetch("/api/admin/new/validate-urls");
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        total?: number;
        itemCount?: number;
        selectedArtworks?: number;
        heroCount?: number;
        ok?: number;
        dead?: number;
        deadList?: Array<{
          id: string;
          titleTR: string;
          imageUrl: string;
          reason?: string;
          field?: string;
          category?: string;
        }>;
      } | null;
      if (res.ok && data && typeof data.total === "number") {
        setValidateResult({
          total: data.total,
          selectedArtworks: data.selectedArtworks,
          ok: data.ok ?? 0,
          dead: data.dead ?? 0,
          deadList: data.deadList ?? [],
        });
        if ((data.dead ?? 0) > 0) {
          setMessage(`⚠️ ${data.dead} ölü / sorunlu link bulundu`);
        } else if (data.total === 0) {
          setMessage(
            `ℹ️ Kontrol edilecek foto yok (items: ${data.itemCount ?? 0}, kapak: ${data.heroCount ?? 0}). Önce “Artworks’ten içe aktar” veya foto yükle.`
          );
        } else {
          setMessage(
            `✅ Kontrol tamam — ${data.ok}/${data.total} erişilebilir`
          );
        }
      } else {
        setValidateResult({ total: 0, ok: 0, dead: 0, deadList: [] });
        setMessage(
          `❌ Link kontrolü başarısız${
            data?.error ? `: ${data.error}` : ` (HTTP ${res.status})`
          }`
        );
      }
    } catch (e) {
      alertUnlessAdminAuthError(e, "Link kontrolü başarısız");
      setValidateResult({ total: 0, ok: 0, dead: 0, deadList: [] });
      setMessage(
        e instanceof Error
          ? `❌ Link kontrolü başarısız: ${e.message}`
          : "❌ Link kontrolü başarısız"
      );
    } finally {
      setValidateLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!auth) return;
    void loadCatalog();
  }, [auth, loadCatalog]);

  const updateMeta = <K extends keyof NewCatalogConfig>(
    key: K,
    value: NewCatalogConfig[K]
  ) => {
    setCatalog((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const patchCategory = (id: string, patch: Partial<NewCatalogCategory>) => {
    setCatalog((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        categories: prev.categories.map((c) =>
          c.id === id ? { ...c, ...patch } : c
        ),
      };
    });
  };

  const patchItem = (
    itemId: string,
    patch: Partial<{ title: string; dimensions: string; categoryId: string }>
  ) => {
    setCatalog((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: (prev.items ?? []).map((i) =>
          i.id === itemId ? { ...i, ...patch } : i
        ),
      };
    });
  };

  /** Fotoğrafı başka kategoriye taşı; başlığı yeni kategori adı yap. */
  const moveItemToCategory = (itemId: string, targetCategoryId: string) => {
    setCatalog((prev) => {
      if (!prev) return prev;
      const target = prev.categories.find((c) => c.id === targetCategoryId);
      if (!target) return prev;
      const item = (prev.items ?? []).find((i) => i.id === itemId);
      if (!item || item.categoryId === targetCategoryId) return prev;

      const wasSelected = prev.categories.some((c) =>
        c.selectedArtworkIds.includes(itemId)
      );

      return {
        ...prev,
        items: (prev.items ?? []).map((i) =>
          i.id === itemId
            ? { ...i, categoryId: targetCategoryId, title: target.name }
            : i
        ),
        categories: prev.categories.map((c) => {
          const without = c.selectedArtworkIds.filter((id) => id !== itemId);
          if (c.id === targetCategoryId && wasSelected) {
            return {
              ...c,
              selectedArtworkIds: Array.from(new Set([...without, itemId])),
            };
          }
          return { ...c, selectedArtworkIds: without };
        }),
      };
    });
    setMoveItemId(null);
    setMessage("✅ Fotoğraf kategoriye taşındı (Kaydet’i unutma)");
  };

  const addCategory = () => {
    setCatalog((prev) => {
      if (!prev) return prev;
      const baseName = "Yeni kategori";
      let name = baseName;
      let n = 2;
      const names = new Set(prev.categories.map((c) => c.name.toLowerCase()));
      while (names.has(name.toLowerCase())) {
        name = `${baseName} ${n++}`;
      }
      const id = `${slugifyCategoryName(name)}-${Date.now().toString(36).slice(-4)}`;
      const neu: NewCatalogCategory = {
        id,
        name,
        enabled: true,
        sortOrder: prev.categories.length + 1,
        intro: "",
        selectedArtworkIds: [],
      };
      setActiveCatId(id);
      return { ...prev, categories: [...prev.categories, neu] };
    });
  };

  /** Düzenleme sırasında boş satırları da tut (UI). */
  const mapVariantsDraft = (variants: NewCatalogPriceVariant[] | undefined) =>
    (Array.isArray(variants) ? variants : []).map((v) => ({
      size: String(v.size || ""),
      sizeEN: typeof v.sizeEN === "string" ? v.sizeEN : "",
      priceTRY: Number(v.priceTRY) || 0,
      priceUSD: Number.isFinite(Number(v.priceUSD)) ? Number(v.priceUSD) : 0,
    }));

  /** Kaydet / % / özet tablo: sadece dolu satırlar. */
  const normalizeVariants = (variants: NewCatalogPriceVariant[] | undefined) =>
    mapVariantsDraft(variants)
      .map((v) => ({
        size: v.size.trim(),
        sizeEN: String(v.sizeEN || "").trim() || undefined,
        priceTRY: Number(v.priceTRY) || 0,
        priceUSD: Number.isFinite(Number(v.priceUSD)) ? Number(v.priceUSD) : undefined,
      }))
      .filter(
        (v) =>
          v.size &&
          (v.priceTRY > 0 || (typeof v.priceUSD === "number" && v.priceUSD > 0))
      );

  const patchActiveCategoryVariants = (
    variants: NewCatalogPriceVariant[],
    { prune = false }: { prune?: boolean } = {}
  ) => {
    if (!activeCat) return;
    patchCategory(activeCat.id, {
      priceVariants: prune ? normalizeVariants(variants) : mapVariantsDraft(variants),
    });
  };

  const addVariantRow = () => {
    if (!activeCat) return;
    const next = mapVariantsDraft(activeCat.priceVariants);
    next.push({ size: "", sizeEN: "", priceTRY: 0, priceUSD: 0 });
    patchActiveCategoryVariants(next);
  };

  const updateVariantRow = (
    index: number,
    patch: Partial<NewCatalogPriceVariant>
  ) => {
    if (!activeCat) return;
    const next = mapVariantsDraft(activeCat.priceVariants);
    if (!next[index]) return;
    next[index] = { ...next[index], ...patch };
    patchActiveCategoryVariants(next);
  };

  const removeVariantRow = (index: number) => {
    if (!activeCat) return;
    const next = mapVariantsDraft(activeCat.priceVariants);
    next.splice(index, 1);
    patchActiveCategoryVariants(next);
  };

  const applyPercentToCategory = (categoryId: string, percent: number) => {
    const cat = catalog?.categories.find((c) => c.id === categoryId);
    if (!cat) return;
    const base = normalizeVariants(cat.priceVariants);
    if (!base.length) {
      setMessage(
        "❌ Önce + Varyant ile ölçü/fiyat ekleyin, sonra yüzde uygulayın."
      );
      return;
    }
    const next = base.map((v) => ({
      ...v,
      priceTRY: applyPercentWithRoundingTry(v.priceTRY, percent),
      priceUSD:
        typeof v.priceUSD === "number" && Number.isFinite(v.priceUSD)
          ? applyPercentWithRoundingUsd(v.priceUSD, percent)
          : undefined,
    }));
    patchCategory(categoryId, { priceVariants: next });
  };

  const applyPercentAllCategories = () => {
    if (!catalog) return;
    const p = Number(String(pricePercent).replace(",", "."));
    if (!Number.isFinite(p) || p < -80 || p > 500) {
      setMessage("❌ Geçerli bir yüzde girin (-80 ile 500)");
      return;
    }
    const nextCats = catalog.categories.map((cat) => {
      const vars = normalizeVariants(cat.priceVariants);
      if (!vars.length) return cat;
      return {
        ...cat,
        priceVariants: vars.map((v) => ({
          ...v,
          priceTRY: applyPercentWithRoundingTry(v.priceTRY, p),
          priceUSD:
            typeof v.priceUSD === "number" && Number.isFinite(v.priceUSD)
              ? applyPercentWithRoundingUsd(v.priceUSD, p)
              : undefined,
        })),
      };
    });
    setCatalog({ ...catalog, categories: nextCats });
    setMessage(`✅ /new kategori fiyatlarına %${p} uygulandı (kaydetmeyi unutma).`);
  };

  const toggleArtwork = (artworkId: string) => {
    if (!activeCat) return;
    const ids = [...activeCat.selectedArtworkIds];
    const idx = ids.indexOf(artworkId);
    if (idx >= 0) ids.splice(idx, 1);
    else ids.push(artworkId);
    patchCategory(activeCat.id, { selectedArtworkIds: ids });
  };

  /** Bu kategorideki picker’daki tüm fotoğrafları seç (kapak #1 kalır; yeniler hemen ardına). */
  const selectAllInCategory = () => {
    if (!activeCat || picker.length === 0) return;
    const existing = activeCat.selectedArtworkIds.filter((id) =>
      picker.some((p) => p.id === id)
    );
    const existingSet = new Set(existing);
    const added = picker.map((p) => p.id).filter((id) => !existingSet.has(id));
    if (existing.length === 0) {
      patchCategory(activeCat.id, { selectedArtworkIds: added });
      return;
    }
    const [cover, ...rest] = existing;
    patchCategory(activeCat.id, {
      selectedArtworkIds: [cover, ...added, ...rest],
    });
  };

  const deselectAllInCategory = () => {
    if (!activeCat) return;
    patchCategory(activeCat.id, { selectedArtworkIds: [] });
  };

  const addUploadFiles = (list: FileList | File[]) => {
    const incoming = Array.from(list);
    setUploadFiles((prev) => {
      const seen = new Set(prev.map((f) => `${f.name}-${f.size}-${f.lastModified}`));
      const merged = [...prev];
      for (const f of incoming) {
        const k = `${f.name}-${f.size}-${f.lastModified}`;
        if (seen.has(k)) continue;
        seen.add(k);
        merged.push(f);
      }
      return merged;
    });
  };

  /** New Katalog’a özgü yükleme — artworks’e yazmaz. */
  const startCategoryUpload = async () => {
    if (!catalog || !activeCat) return;
    if (uploadFiles.length === 0) {
      setMessage("❌ En az bir dosya seçin");
      return;
    }
    setUploading(true);
    setUploadProgress(null);
    setMessage("");
    let createdCount = 0;
    const errors: string[] = [];
    try {
      for (let i = 0; i < uploadFiles.length; i += UPLOAD_BATCH) {
        const batch = uploadFiles.slice(i, i + UPLOAD_BATCH);
        setUploadProgress(
          `${Math.min(i + batch.length, uploadFiles.length)} / ${uploadFiles.length}`
        );
        const form = new FormData();
        form.set("categoryId", activeCat.id);
        for (const f of batch) form.append("files", f);
        const res = await adminFetch("/api/admin/new/items/upload", {
          method: "POST",
          body: form,
        });
        const json = (await res.json().catch(() => ({}))) as {
          error?: string;
          errors?: string[];
          createdItems?: { id: string }[];
          catalog?: NewCatalogConfig;
        };
        if (!res.ok) {
          errors.push(json.error || "Yükleme hatası");
          continue;
        }
        if (json.catalog) {
          setCatalog({
            ...json.catalog,
            items: Array.isArray(json.catalog.items) ? json.catalog.items : [],
          });
        }
        createdCount += json.createdItems?.length ?? 0;
        if (Array.isArray(json.errors) && json.errors.length) {
          errors.push(...json.errors);
        }
      }

      if (createdCount === 0) {
        setMessage(
          errors.length
            ? `❌ Yükleme: ${errors[0]}`
            : "⚠️ Yeni foto oluşmadı."
        );
        return;
      }

      setUploadFiles([]);
      setMessage(
        `✅ ${createdCount} foto New Katalog’a yüklendi (“${activeCat.name}”) ve kaydedildi.`
      );
    } catch (e) {
      alertUnlessAdminAuthError(e, "Yükleme başarısız");
      setMessage(e instanceof Error ? `❌ ${e.message}` : "❌ Yükleme başarısız");
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  };

  const setAsFirst = (artworkId: string) => {
    if (!activeCat) return;
    const rest = activeCat.selectedArtworkIds.filter((id) => id !== artworkId);
    patchCategory(activeCat.id, {
      selectedArtworkIds: [artworkId, ...rest],
    });
  };

  const moveSelected = (artworkId: string, dir: -1 | 1) => {
    if (!activeCat) return;
    const ids = [...activeCat.selectedArtworkIds];
    const idx = ids.indexOf(artworkId);
    const next = idx + dir;
    if (idx < 0 || next < 0 || next >= ids.length) return;
    const tmp = ids[idx];
    ids[idx] = ids[next];
    ids[next] = tmp;
    patchCategory(activeCat.id, { selectedArtworkIds: ids });
  };

  const moveCategory = (id: string, dir: -1 | 1) => {
    setCatalog((prev) => {
      if (!prev) return prev;
      const list = [...prev.categories].sort((a, b) => a.sortOrder - b.sortOrder);
      const idx = list.findIndex((c) => c.id === id);
      const next = idx + dir;
      if (idx < 0 || next < 0 || next >= list.length) return prev;
      const tmp = list[idx];
      list[idx] = list[next];
      list[next] = tmp;
      return {
        ...prev,
        categories: list.map((c, i) => ({ ...c, sortOrder: i + 1 })),
      };
    });
  };

  const importFromArtworks = async () => {
    setSyncing(true);
    setMessage("");
    try {
      const res = await adminFetch("/api/admin/new", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "import-artworks" }),
      });
      const data = (await res.json()) as NewCatalogConfig;
      setCatalog({
        ...data,
        items: Array.isArray(data.items) ? data.items : [],
      });
      setActiveCatId((prev) =>
        data.categories.some((c) => c.id === prev)
          ? prev
          : data.categories[0]?.id || ""
      );
      setMessage(
        `✅ Artworks’ten içe aktarıldı — ${data.categories.length} kategori, ${(data.items ?? []).length} foto (mevcut başlıklar korundu)`
      );
    } catch (e) {
      alertUnlessAdminAuthError(e, "İçe aktarım başarısız");
      setMessage(
        e instanceof Error ? `❌ ${e.message}` : "❌ İçe aktarım başarısız"
      );
    } finally {
      setSyncing(false);
    }
  };

  const save = async () => {
    if (!catalog) return;
    setSaving(true);
    setMessage("");
    try {
      // Boş taslak satırları kayda yazma
      const pruned: NewCatalogConfig = {
        ...catalog,
        items: catalog.items ?? [],
        categories: catalog.categories.map((c) => ({
          ...c,
          priceVariants: normalizeVariants(c.priceVariants),
        })),
      };
      const res = await adminFetch("/api/admin/new", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(pruned),
      });
      const data = (await res.json()) as NewCatalogConfig;
      setCatalog(data);
      setMessage("✅ Kaydedildi");
    } catch (e) {
      alertUnlessAdminAuthError(e, "Kaydedilemedi");
      setMessage(e instanceof Error ? `❌ ${e.message}` : "❌ Kaydedilemedi");
    } finally {
      setSaving(false);
    }
  };

  if (auth === null || (auth && !catalog && !loadError)) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-400 flex items-center justify-center">
        Yükleniyor…
      </div>
    );
  }

  if (!auth) return null;

  if (loadError && !catalog) {
    return (
      <div className="min-h-screen bg-zinc-950 text-white flex flex-col items-center justify-center gap-4 p-6">
        <p>{loadError}</p>
        <button
          type="button"
          onClick={() => void loadCatalog()}
          className="px-4 py-2 rounded-lg border border-amber-500/40 text-amber-300 text-sm"
        >
          Tekrar dene
        </button>
      </div>
    );
  }

  if (!catalog) return null;

  const field =
    "w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100";
  const label = "block text-xs uppercase tracking-wider text-zinc-500 mb-1";
  const sortedCats = [...catalog.categories].sort((a, b) => a.sortOrder - b.sortOrder);

  const itemsById = new Map((catalog.items ?? []).map((i) => [i.id, i]));
  const selectedOrdered = (activeCat?.selectedArtworkIds ?? [])
    .map((id) => {
      const item = itemsById.get(id);
      if (!item) return null;
      return {
        id: item.id,
        title: item.title || "Untitled",
        imageUrl: item.imageUrl,
        thumbnailUrl: item.thumbnailUrl || "",
        dimensions: item.dimensions || "",
        priceTR: "",
        priceUSD: "",
        mediaType: item.mediaType,
      } satisfies NewCatalogPickerItem;
    })
    .filter((x): x is NewCatalogPickerItem => Boolean(x));

  return (
    <div className="min-h-screen bg-zinc-950 text-white p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">New Katalog</h1>
            <p className="text-zinc-400 text-sm mt-1">
              Herkese açık:{" "}
              <Link href="/new" className="text-amber-400 hover:underline" target="_blank">
                /new
              </Link>
              {" · "}
              Bağımsız CMS: kategori adı, foto başlığı ve yükleme burada.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/admin"
              className="px-3 py-2 rounded-lg border border-zinc-700 text-sm text-zinc-300"
            >
              Admin
            </Link>
            <button
              type="button"
              onClick={() => void importFromArtworks()}
              disabled={syncing}
              className="px-3 py-2 rounded-lg border border-zinc-700 text-sm text-zinc-200 disabled:opacity-50"
              title="Artworks’teki kategorileri ve fotoları bir kez New Katalog’a kopyalar; mevcut isimleri ezmez"
            >
              {syncing ? "Aktarılıyor…" : "Artworks’ten içe aktar"}
            </button>
            <button
              type="button"
              onClick={() => void validateImageUrls()}
              disabled={validateLoading}
              className="px-3 py-2 rounded-lg border border-zinc-700 text-sm text-zinc-200 disabled:opacity-50"
            >
              {validateLoading ? "Kontrol…" : "Ölü link / foto kontrol"}
            </button>
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 text-sm disabled:opacity-50"
            >
              {saving ? "Kaydediliyor…" : "Kaydet"}
            </button>
          </div>
        </div>

        {message ? <p className="text-sm text-zinc-300">{message}</p> : null}

        {validateResult ? (
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 space-y-2 text-sm">
            <p className="text-zinc-300">
              Toplam kontrol:{" "}
              <span className="font-semibold text-zinc-100">{validateResult.total}</span>
              {typeof validateResult.selectedArtworks === "number" ? (
                <>
                  {" "}
                  · Seçili eser:{" "}
                  <span className="font-semibold text-zinc-100">
                    {validateResult.selectedArtworks}
                  </span>
                </>
              ) : null}{" "}
              · Erişilebilir:{" "}
              <span className="font-semibold text-green-500">{validateResult.ok}</span> · Ölü:{" "}
              <span className="font-semibold text-red-500">{validateResult.dead}</span>
            </p>
            {validateResult.deadList.length > 0 ? (
              <ul className="max-h-56 overflow-auto space-y-2 text-xs">
                {validateResult.deadList.map((d, i) => (
                  <li
                    key={`${d.id}-${d.field || "x"}-${i}`}
                    className="rounded border border-red-500/30 bg-red-500/5 p-2"
                  >
                    <div className="text-red-200 font-medium">
                      {d.titleTR}
                      {d.category ? ` · ${d.category}` : ""}
                      {d.field ? ` · ${d.field}` : ""}
                    </div>
                    {d.reason ? (
                      <div className="text-zinc-400 mt-0.5">{d.reason}</div>
                    ) : null}
                    {d.imageUrl ? (
                      <div className="text-zinc-500 break-all mt-0.5">{d.imageUrl}</div>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        <section className="rounded-xl border border-zinc-800 bg-zinc-900/40 overflow-hidden">
          <button
            type="button"
            className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-zinc-900/60"
            onClick={() => setOpenPriceList((v) => !v)}
          >
            <h2 className="font-medium">/new fiyat listesi</h2>
            <span className="text-zinc-500 text-sm">{openPriceList ? "▲" : "▼"}</span>
          </button>
          {openPriceList ? (
            <div className="px-4 pb-4 space-y-3 border-t border-zinc-800">
              <div className="flex flex-wrap items-center justify-end gap-2 pt-3">
                <input
                  className="w-28 rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-sm"
                  placeholder="% (örn 10, -5)"
                  value={pricePercent}
                  onChange={(e) => setPricePercent(e.target.value)}
                />
                <button
                  type="button"
                  className="px-3 py-1.5 rounded border border-zinc-700 text-xs"
                  onClick={applyPercentAllCategories}
                >
                  Tüm kategorilere % uygula
                </button>
              </div>
              <div className="overflow-auto rounded-lg border border-zinc-800">
                <table className="min-w-full text-xs">
                  <thead className="bg-zinc-900/80 text-zinc-400">
                    <tr>
                      <th className="px-3 py-2 text-left">Kategori</th>
                      <th className="px-3 py-2 text-left">Varyant</th>
                      <th className="px-3 py-2 text-left">TRY</th>
                      <th className="px-3 py-2 text-left">USD</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedCats.flatMap((cat) => {
                      const vars = normalizeVariants(cat.priceVariants);
                      if (!vars.length) {
                        return (
                          <tr
                            key={`${cat.id}-empty`}
                            className="border-t border-zinc-800"
                          >
                            <td className="px-3 py-2">{cat.name}</td>
                            <td className="px-3 py-2 text-zinc-500" colSpan={3}>
                              Fiyat yok — aşağıdan / soldan sıfırdan ekle
                            </td>
                          </tr>
                        );
                      }
                      return vars.map((v, i) => (
                        <tr
                          key={`${cat.id}-${i}`}
                          className="border-t border-zinc-800"
                        >
                          <td className="px-3 py-2">
                            {i === 0 ? cat.name : ""}
                          </td>
                          <td className="px-3 py-2">{v.size}</td>
                          <td className="px-3 py-2">
                            {Math.round(v.priceTRY).toLocaleString("tr-TR")} ₺
                          </td>
                          <td className="px-3 py-2">
                            {typeof v.priceUSD === "number" && v.priceUSD > 0
                              ? `$${Math.round(v.priceUSD).toLocaleString("en-US")}`
                              : "—"}
                          </td>
                        </tr>
                      ));
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </section>

        <section className="rounded-xl border border-zinc-800 bg-zinc-900/40 overflow-hidden">
          <button
            type="button"
            className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-zinc-900/60"
            onClick={() => setOpenHero((v) => !v)}
          >
            <div>
              <h2 className="font-medium">Katalog kapak fotoğrafları</h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                {(catalog.heroImages ?? []).length} kapak · /new her girişte
                rastgele biri
              </p>
            </div>
            <span className="text-zinc-500 text-sm">{openHero ? "▲" : "▼"}</span>
          </button>
          {openHero ? (
            <div className="px-4 pb-4 space-y-3 border-t border-zinc-800 pt-3">
              <p className="text-xs text-zinc-500">
                Birden fazla kapak ekleyebilirsin. Boşsa ilk kategorinin ilk
                fotoğrafı kullanılır.
              </p>
              {(catalog.heroImages ?? []).length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {(catalog.heroImages ?? []).map((url, idx) => (
                    <div
                      key={`${url}-${idx}`}
                      className="relative rounded-lg border border-zinc-800 overflow-hidden bg-zinc-950"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={displayMediaSrc(url, 800)}
                        alt={`Kapak ${idx + 1}`}
                        className="w-full h-28 object-cover"
                      />
                      <button
                        type="button"
                        className="absolute top-1 right-1 px-2 py-0.5 text-[10px] rounded bg-black/70 border border-red-500/40 text-red-300"
                        onClick={() => {
                          const next = (catalog.heroImages ?? []).filter(
                            (_, i) => i !== idx
                          );
                          setCatalog((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  heroImages: next,
                                  heroImage: next[0] || "",
                                }
                              : prev
                          );
                        }}
                      >
                        Kaldır
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="h-24 rounded-lg border border-dashed border-zinc-700 grid place-items-center text-xs text-zinc-500">
                  Kapak yok
                </div>
              )}
              <div className="flex flex-wrap gap-2 items-center">
                <label className="cursor-pointer px-3 py-2 rounded-lg border border-zinc-700 text-sm hover:bg-zinc-800">
                  {heroUploading ? "Yükleniyor…" : "Kapak ekle (çoklu)"}
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    disabled={heroUploading}
                    onChange={(e) => {
                      const list = e.target.files
                        ? Array.from(e.target.files)
                        : [];
                      e.target.value = "";
                      if (!list.length) return;
                      void (async () => {
                        setHeroUploading(true);
                        setMessage("");
                        try {
                          const form = new FormData();
                          for (const f of list) form.append("files", f);
                          const res = await adminFetch("/api/admin/new/upload", {
                            method: "POST",
                            body: form,
                          });
                          const data = (await res.json()) as {
                            catalog?: NewCatalogConfig;
                            error?: string;
                          };
                          if (!res.ok)
                            throw new Error(data.error || "Yükleme başarısız");
                          if (data.catalog) {
                            setCatalog({
                              ...data.catalog,
                              items: Array.isArray(data.catalog.items)
                                ? data.catalog.items
                                : [],
                              heroImages: Array.isArray(data.catalog.heroImages)
                                ? data.catalog.heroImages
                                : data.catalog.heroImage
                                  ? [data.catalog.heroImage]
                                  : [],
                            });
                          }
                          setMessage(
                            `✅ ${list.length} kapak eklendi / kaydedildi`
                          );
                        } catch (err) {
                          alertUnlessAdminAuthError(err, "Kapak yüklenemedi");
                          setMessage(
                            err instanceof Error
                              ? `❌ ${err.message}`
                              : "❌ Kapak yüklenemedi"
                          );
                        } finally {
                          setHeroUploading(false);
                        }
                      })();
                    }}
                  />
                </label>
                {(catalog.heroImages ?? []).length > 0 ? (
                  <button
                    type="button"
                    className="px-3 py-2 rounded-lg border border-red-500/40 text-red-300 text-sm"
                    onClick={() => {
                      setCatalog((prev) =>
                        prev
                          ? { ...prev, heroImages: [], heroImage: "" }
                          : prev
                      );
                    }}
                  >
                    Tüm kapakları temizle
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </section>

        <section className="rounded-xl border border-zinc-800 bg-zinc-900/40 overflow-hidden">
          <button
            type="button"
            className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-zinc-900/60"
            onClick={() => setOpenPageTexts((v) => !v)}
          >
            <h2 className="font-medium">Sayfa metinleri</h2>
            <span className="text-zinc-500 text-sm">
              {openPageTexts ? "▲" : "▼"}
            </span>
          </button>
          {openPageTexts ? (
            <div className="px-4 pb-4 space-y-3 border-t border-zinc-800 pt-3">
              <div className="grid md:grid-cols-2 gap-3">
                {(
                  [
                    ["brand", "Marka"],
                    ["subtitle", "Alt başlık"],
                    ["years", "Yıllar"],
                    ["tagline", "Etiket"],
                    ["artistName", "Sanatçı"],
                    ["artistRole", "Rol"],
                    ["website", "Website"],
                    ["instagram", "Instagram"],
                  ] as const
                ).map(([key, title]) => (
                  <label key={key} className="block">
                    <span className={label}>{title}</span>
                    <input
                      className={field}
                      value={String(catalog[key] ?? "")}
                      onChange={(e) => updateMeta(key, e.target.value)}
                    />
                  </label>
                ))}
              </div>
              <label className="block">
                <span className={label}>Fiyat açıklama metni</span>
                <textarea
                  className={`${field} min-h-[72px]`}
                  value={catalog.priceNote ?? ""}
                  onChange={(e) => updateMeta("priceNote", e.target.value)}
                  placeholder="Farklı ölçüler ve renkler için talep edebilirsiniz..."
                />
              </label>
              <label className="block">
                <span className={label}>Giriş metni</span>
                <textarea
                  className={`${field} min-h-[80px]`}
                  value={catalog.intro}
                  onChange={(e) => updateMeta("intro", e.target.value)}
                />
              </label>
            </div>
          ) : null}
        </section>

        <div className="grid lg:grid-cols-[260px_1fr] gap-4">
          <aside className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-3 space-y-2 self-start">
            <div className="flex items-center justify-between gap-2 px-1 mb-2">
              <h2 className="font-medium text-sm">Kategoriler</h2>
              <div className="flex items-center gap-2">
                <span className="text-xs text-zinc-500">{sortedCats.length}</span>
                <button
                  type="button"
                  onClick={addCategory}
                  className="px-2 py-0.5 text-[11px] rounded border border-amber-500/40 text-amber-300"
                >
                  + Kategori
                </button>
              </div>
            </div>
            {sortedCats.length === 0 ? (
              <p className="text-sm text-zinc-500 px-1">
                Henüz kategori yok. “+ Kategori” veya “Artworks’ten içe aktar”.
              </p>
            ) : (
              sortedCats.map((cat, index) => (
                <div
                  key={cat.id}
                  className={`rounded-lg border p-2 ${
                    cat.id === activeCatId
                      ? "border-amber-500/50 bg-amber-500/10"
                      : "border-zinc-800"
                  }`}
                >
                  <button
                    type="button"
                    className="w-full text-left text-sm font-medium"
                    onClick={() => setActiveCatId(cat.id)}
                  >
                    {cat.name === "Uncategorized" ? "📁 " : ""}
                    {cat.name}
                    <span className="block text-[11px] text-zinc-500 mt-0.5">
                      {cat.selectedArtworkIds.length} seçili
                      {!cat.enabled ? " · gizli" : ""}
                    </span>
                  </button>
                  <div className="flex gap-1 mt-2">
                    <button
                      type="button"
                      className="px-2 py-0.5 text-[11px] border border-zinc-700 rounded disabled:opacity-40"
                      disabled={index === 0}
                      onClick={() => moveCategory(cat.id, -1)}
                    >
                      ▲
                    </button>
                    <button
                      type="button"
                      className="px-2 py-0.5 text-[11px] border border-zinc-700 rounded disabled:opacity-40"
                      disabled={index === sortedCats.length - 1}
                      onClick={() => moveCategory(cat.id, 1)}
                    >
                      ▼
                    </button>
                  </div>
                </div>
              ))
            )}
          </aside>

          <section className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 space-y-4">
            {!activeCat ? (
              <p className="text-zinc-500 text-sm">Sol listeden kategori seçin.</p>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-[220px] flex-1 space-y-2">
                    <label className="block">
                      <span className={label}>Kategori adı</span>
                      <input
                        className={`${field} text-lg font-medium`}
                        value={activeCat.name}
                        onChange={(e) =>
                          patchCategory(activeCat.id, { name: e.target.value })
                        }
                      />
                    </label>
                    <p className="text-xs text-zinc-500">
                      Tick ile yayınla. Sıra = gösterim sırası. Foto başlıklarını
                      aşağıda düzenleyebilirsin.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-2 text-sm text-zinc-300">
                      <input
                        type="checkbox"
                        checked={activeCat.enabled}
                        onChange={(e) =>
                          patchCategory(activeCat.id, { enabled: e.target.checked })
                        }
                      />
                      Yayında göster
                    </label>
                    <button
                      type="button"
                      onClick={() => void save()}
                      disabled={saving}
                      className="px-4 py-2 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 text-sm disabled:opacity-50"
                    >
                      {saving ? "Kaydediliyor…" : "Tümünü kaydet"}
                    </button>
                  </div>
                </div>

                <label className="block">
                  <span className={label}>Kategori açıklaması (opsiyonel)</span>
                  <textarea
                    className={`${field} min-h-[64px]`}
                    value={activeCat.intro}
                    onChange={(e) =>
                      patchCategory(activeCat.id, { intro: e.target.value })
                    }
                  />
                </label>

                <div className="rounded-xl border border-amber-500/20 bg-zinc-950/50 p-3 space-y-3">
                  <div>
                    <h3 className="text-sm font-medium text-zinc-200">
                      Bu kategoriye foto yükle
                    </h3>
                    <p className="mt-1 text-[11px] text-zinc-500">
                      Doğrudan New Katalog’a kaydolur (Artworks’e yazılmaz).{" "}
                      <span className="text-amber-300/90">{activeCat.name}</span>{" "}
                      altına eklenir, seçilir ve kaydedilir.
                    </p>
                  </div>
                  <div
                    onDragEnter={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                      if (e.dataTransfer?.files?.length) {
                        addUploadFiles(e.dataTransfer.files);
                      }
                    }}
                    className={`rounded-xl border border-dashed p-4 transition ${
                      isDragging
                        ? "border-amber-500/70 bg-amber-500/10"
                        : "border-zinc-700 bg-zinc-900/30"
                    }`}
                  >
                    <p className="text-sm text-zinc-300 mb-3">
                      Sürükle-bırak veya dosya seç (çoklu)
                    </p>
                    <input
                      type="file"
                      multiple
                      accept="image/*,video/*"
                      onChange={(e) => {
                        if (e.target.files) addUploadFiles(e.target.files);
                        e.target.value = "";
                      }}
                      className="block w-full text-sm text-zinc-300 file:mr-4 file:rounded-lg file:border-0 file:bg-zinc-800 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-zinc-100"
                    />
                    {uploadFiles.length > 0 ? (
                      <p className="mt-2 text-xs text-zinc-400">
                        Seçili: {uploadFiles.length} dosya ·{" "}
                        {Math.round(
                          uploadFiles.reduce((s, f) => s + f.size, 0) / 1024 / 1024
                        )}{" "}
                        MB
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={uploading || uploadFiles.length === 0}
                      onClick={() => void startCategoryUpload()}
                      className="px-4 py-2 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-200 text-sm disabled:opacity-50"
                    >
                      {uploading
                        ? uploadProgress
                          ? `Yükleniyor ${uploadProgress}`
                          : "Yükleniyor…"
                        : "Yükle ve kategoriye ekle"}
                    </button>
                    {uploadFiles.length > 0 ? (
                      <button
                        type="button"
                        disabled={uploading}
                        onClick={() => setUploadFiles([])}
                        className="px-3 py-2 rounded-lg border border-zinc-700 text-xs text-zinc-300"
                      >
                        Seçimi temizle
                      </button>
                    ) : null}
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-800 bg-zinc-950/50 p-3 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-medium text-zinc-200">
                      /new fiyat varyantları (kategori bazlı)
                    </h3>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        className="px-2 py-1 text-[11px] border border-zinc-700 rounded"
                        onClick={addVariantRow}
                      >
                        + Varyant
                      </button>
                      <button
                        type="button"
                        className="px-2 py-1 text-[11px] border border-zinc-700 rounded"
                        onClick={() => {
                          const p = Number(String(pricePercent).replace(",", "."));
                          if (!Number.isFinite(p)) {
                            setMessage("❌ Üstteki yüzde alanına değer girin (örn. 10 veya -5)");
                            return;
                          }
                          const before = normalizeVariants(activeCat.priceVariants).length;
                          applyPercentToCategory(activeCat.id, p);
                          if (before > 0) {
                            setMessage(
                              `✅ ${activeCat.name} kategorisindeki /new fiyatlarına %${p} uygulandı (Kaydet’i unutma).`
                            );
                          }
                        }}
                      >
                        Kategoriye % uygula
                      </button>
                    </div>
                  </div>

                  {(activeCat.priceVariants ?? []).length === 0 ? (
                    <p className="text-xs text-zinc-500">
                      Bu kategori için henüz fiyat yok. Eski katalogdan otomatik
                      gelmez — + Varyant ile sıfırdan ekle, sonra Kaydet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {(activeCat.priceVariants ?? []).map((v, index) => (
                        <div
                          key={`${activeCat.id}-v-${index}`}
                          className="grid grid-cols-12 gap-2 rounded-lg border border-zinc-800 p-2"
                        >
                          <input
                            className="col-span-12 md:col-span-3 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-sm"
                            placeholder="Ölçü (TR)"
                            value={v.size}
                            onChange={(e) =>
                              updateVariantRow(index, { size: e.target.value })
                            }
                          />
                          <input
                            className="col-span-12 md:col-span-3 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-sm"
                            placeholder="Size (EN)"
                            value={v.sizeEN ?? ""}
                            onChange={(e) =>
                              updateVariantRow(index, { sizeEN: e.target.value })
                            }
                          />
                          <input
                            className="col-span-6 md:col-span-2 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-sm"
                            placeholder="TRY"
                            type="number"
                            value={v.priceTRY ?? 0}
                            onChange={(e) =>
                              updateVariantRow(index, {
                                priceTRY: Number(e.target.value) || 0,
                              })
                            }
                          />
                          <input
                            className="col-span-6 md:col-span-2 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-sm"
                            placeholder="USD"
                            type="number"
                            value={v.priceUSD ?? 0}
                            onChange={(e) =>
                              updateVariantRow(index, {
                                priceUSD: Number(e.target.value) || 0,
                              })
                            }
                          />
                          <button
                            type="button"
                            className="col-span-12 md:col-span-2 rounded border border-red-500/40 px-2 py-1 text-xs text-red-300"
                            onClick={() => removeVariantRow(index)}
                          >
                            Sil
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {selectedOrdered.length > 0 ? (
                  <div className="space-y-2">
                    <h3 className="text-sm font-medium text-zinc-200">
                      Seçili sıra ({selectedOrdered.length})
                    </h3>
                    <div className="space-y-2">
                      {selectedOrdered.map((item, index) => (
                        <div
                          key={item.id}
                          className="flex items-center gap-3 rounded-lg border border-zinc-800 bg-zinc-950/60 p-2"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={displayMediaSrc(
                              item.thumbnailUrl || item.imageUrl,
                              640
                            )}
                            alt=""
                            className="w-14 h-14 object-cover rounded bg-zinc-900"
                          />
                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="text-amber-400/90 text-sm shrink-0">
                                #{String(index + 1).padStart(2, "0")}
                              </span>
                              <input
                                className="min-w-0 flex-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-sm text-zinc-100"
                                value={item.title}
                                onChange={(e) =>
                                  patchItem(item.id, { title: e.target.value })
                                }
                              />
                              {index === 0 ? (
                                <span className="text-[10px] uppercase tracking-wider text-emerald-400 shrink-0">
                                  İlk / Kapak
                                </span>
                              ) : null}
                            </div>
                            <input
                              className="w-full rounded border border-zinc-800 bg-transparent px-2 py-0.5 text-[11px] text-zinc-400"
                              placeholder="Ölçü (opsiyonel)"
                              value={item.dimensions}
                              onChange={(e) =>
                                patchItem(item.id, {
                                  dimensions: e.target.value,
                                })
                              }
                            />
                          </div>
                          <div className="flex flex-wrap gap-1">
                            <button
                              type="button"
                              className="px-2 py-1 text-[11px] border border-zinc-700 rounded disabled:opacity-40"
                              disabled={index === 0}
                              onClick={() => moveSelected(item.id, -1)}
                            >
                              ▲
                            </button>
                            <button
                              type="button"
                              className="px-2 py-1 text-[11px] border border-zinc-700 rounded disabled:opacity-40"
                              disabled={index === selectedOrdered.length - 1}
                              onClick={() => moveSelected(item.id, 1)}
                            >
                              ▼
                            </button>
                            {index !== 0 ? (
                              <button
                                type="button"
                                className="px-2 py-1 text-[11px] border border-emerald-500/40 text-emerald-300 rounded"
                                onClick={() => setAsFirst(item.id)}
                              >
                                İlk yap
                              </button>
                            ) : null}
                            <button
                              type="button"
                              className="px-2 py-1 text-[11px] border border-red-500/40 text-red-300 rounded"
                              onClick={() => toggleArtwork(item.id)}
                            >
                              Çıkar
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="rounded-xl border border-zinc-800 bg-zinc-950/40 overflow-hidden">
                  <button
                    type="button"
                    className="w-full flex items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-zinc-900/50"
                    onClick={() => setOpenCategoryPhotos((v) => !v)}
                  >
                    <h3 className="text-sm font-medium text-zinc-200">
                      Kategorideki fotoğraflar
                      {` (${selectedSet.size}/${picker.length} seçili)`}
                    </h3>
                    <span className="text-zinc-500 text-sm">
                      {openCategoryPhotos ? "▲" : "▼"}
                    </span>
                  </button>
                  {openCategoryPhotos ? (
                    <div className="px-3 pb-3 space-y-2 border-t border-zinc-800 pt-2">
                  <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="px-2.5 py-1 text-[11px] rounded border border-amber-500/40 text-amber-300 disabled:opacity-40"
                        disabled={picker.length === 0}
                        onClick={selectAllInCategory}
                      >
                        Tümünü seç
                      </button>
                      <button
                        type="button"
                        className="px-2.5 py-1 text-[11px] rounded border border-zinc-700 text-zinc-300 disabled:opacity-40"
                        disabled={
                          !activeCat ||
                          activeCat.selectedArtworkIds.length === 0
                        }
                        onClick={deselectAllInCategory}
                      >
                        Tümünü kaldır
                      </button>
                  </div>
                  <p className="text-[11px] text-zinc-500">
                    Tick = yayın. Yeni yüklenenler kapağın hemen ardına eklenir
                    (kapak #1 kalır). Fotoğrafa tıkla → kategori değiştir.
                  </p>
                  {picker.length === 0 ? (
                    <p className="text-sm text-zinc-500">
                      Bu kategoride foto yok. Yukarıdan yükle veya Artworks’ten
                      içe aktar.
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                      {picker.map((item) => {
                        const checked = selectedSet.has(item.id);
                        const order = checked
                          ? activeCat.selectedArtworkIds.indexOf(item.id) + 1
                          : 0;
                        const src = displayMediaSrc(
                          item.thumbnailUrl || item.imageUrl,
                          640
                        );
                        const menuOpen = moveItemId === item.id;
                        return (
                          <div
                            key={item.id}
                            className={`relative rounded-lg border overflow-hidden ${
                              checked
                                ? "border-amber-500/60 ring-1 ring-amber-500/30"
                                : "border-zinc-800"
                            }`}
                          >
                            <input
                              type="checkbox"
                              className="absolute top-2 left-2 z-20 h-4 w-4"
                              checked={checked}
                              onChange={() => toggleArtwork(item.id)}
                              title="Yayına ekle / çıkar"
                            />
                            <button
                              type="button"
                              className="absolute top-2 right-2 z-20 px-1.5 py-0.5 text-[10px] rounded bg-black/70 border border-zinc-600 text-zinc-200"
                              onClick={() =>
                                setMoveItemId((id) =>
                                  id === item.id ? null : item.id
                                )
                              }
                            >
                              Kategori
                            </button>
                            <button
                              type="button"
                              className="block w-full text-left"
                              onClick={() =>
                                setMoveItemId((id) =>
                                  id === item.id ? null : item.id
                                )
                              }
                            >
                              {isVideoUrl(item.imageUrl) ||
                              item.mediaType === "video" ? (
                                <div className="h-36 bg-zinc-900 grid place-items-center text-xs text-zinc-400">
                                  Video
                                </div>
                              ) : (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={src}
                                  alt={item.title}
                                  className="w-full h-36 object-cover bg-zinc-900"
                                  loading="lazy"
                                />
                              )}
                            </button>
                            {menuOpen ? (
                              <div className="absolute inset-x-1 top-9 z-30 max-h-40 overflow-auto rounded-md border border-zinc-600 bg-zinc-950 shadow-xl p-1">
                                <p className="px-2 py-1 text-[10px] text-zinc-500">
                                  Taşı →
                                </p>
                                {sortedCats.map((c) => (
                                  <button
                                    key={c.id}
                                    type="button"
                                    disabled={c.id === activeCat.id}
                                    className="w-full text-left px-2 py-1.5 text-[11px] rounded hover:bg-zinc-800 disabled:opacity-40 disabled:hover:bg-transparent"
                                    onClick={() =>
                                      moveItemToCategory(item.id, c.id)
                                    }
                                  >
                                    {c.name}
                                    {c.id === activeCat.id ? " (şu an)" : ""}
                                  </button>
                                ))}
                              </div>
                            ) : null}
                            <div className="p-2 text-[11px] leading-snug">
                              <div className="truncate text-zinc-200">
                                {item.title}
                              </div>
                              {checked ? (
                                <div className="text-amber-400 mt-0.5">
                                  Seçili #{order}
                                  {order === 1 ? " · İlk" : ""}
                                </div>
                              ) : (
                                <div className="text-zinc-500 mt-0.5">
                                  Eklemek için işaretle
                                </div>
                              )}
                              {checked && order !== 1 ? (
                                <button
                                  type="button"
                                  className="mt-1 text-[10px] text-emerald-300 underline"
                                  onClick={() => setAsFirst(item.id)}
                                >
                                  İlk fotoğraf yap
                                </button>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                    </div>
                  ) : null}
                </div>
              </>
            )}
          </section>
        </div>

        <button
          type="button"
          onClick={() => void save()}
          disabled={saving}
          className="w-full px-4 py-3 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-200 disabled:opacity-50"
        >
          {saving ? "Kaydediliyor…" : "Tümünü kaydet"}
        </button>
      </div>
    </div>
  );
}
