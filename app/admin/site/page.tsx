"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ADMIN_LOGIN_PATH,
  adminFetch,
  alertUnlessAdminAuthError,
  verifyAdminSession,
} from "@/lib/admin-auth-client";
import type { LocalizedText, SiteContent, SiteHighlight } from "@/lib/site-content-types";
import { displayMediaSrc } from "@/lib/tanidikalan-media";

type Tab = "home" | "catalog" | "about" | "contact" | "general";

function LocFields({
  label,
  value,
  onChange,
  rows = 2,
}: {
  label: string;
  value: LocalizedText;
  onChange: (v: LocalizedText) => void;
  rows?: number;
}) {
  return (
    <div className="space-y-2 rounded-lg border border-zinc-800 p-3">
      <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">{label}</p>
      <label className="block text-xs text-zinc-400">
        TR
        <textarea
          className="mt-1 w-full rounded border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
          rows={rows}
          value={value.tr}
          onChange={(e) => onChange({ ...value, tr: e.target.value })}
        />
      </label>
      <label className="block text-xs text-zinc-400">
        EN
        <textarea
          className="mt-1 w-full rounded border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
          rows={rows}
          value={value.en}
          onChange={(e) => onChange({ ...value, en: e.target.value })}
        />
      </label>
    </div>
  );
}

function ImageField({
  label,
  url,
  uploading,
  onUpload,
  onClear,
}: {
  label: string;
  url: string;
  uploading: boolean;
  onUpload: (file: File) => void;
  onClear: () => void;
}) {
  return (
    <div className="rounded-lg border border-zinc-800 p-3">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
        {label}
      </p>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={displayMediaSrc(url, 640)}
          alt=""
          className="mb-2 h-36 w-full rounded object-cover bg-zinc-950"
        />
      ) : (
        <div className="mb-2 flex h-24 items-center justify-center rounded bg-zinc-900 text-xs text-zinc-600">
          Görsel yok
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <label className="cursor-pointer rounded border border-zinc-700 px-3 py-1.5 text-xs hover:bg-zinc-800">
          {uploading ? "Yükleniyor…" : "Yükle"}
          <input
            type="file"
            accept="image/*"
            className="hidden"
            disabled={uploading}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUpload(f);
              e.target.value = "";
            }}
          />
        </label>
        {url ? (
          <button
            type="button"
            className="rounded border border-red-500/40 px-3 py-1.5 text-xs text-red-300"
            onClick={onClear}
          >
            Kaldır
          </button>
        ) : null}
      </div>
    </div>
  );
}

export default function AdminSitePage() {
  const router = useRouter();
  const [auth, setAuth] = useState<boolean | null>(null);
  const [content, setContent] = useState<SiteContent | null>(null);
  const [tab, setTab] = useState<Tab>("home");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [uploadingField, setUploadingField] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await adminFetch("/api/admin/site");
      const data = (await res.json()) as SiteContent;
      setContent(data);
    } catch (e) {
      alertUnlessAdminAuthError(e, "İçerik yüklenemedi");
    } finally {
      setLoading(false);
    }
  };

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

  useEffect(() => {
    if (auth) void load();
  }, [auth]);

  const save = async () => {
    if (!content) return;
    setSaving(true);
    setMessage("");
    try {
      const res = await adminFetch("/api/admin/site", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(content),
      });
      const data = (await res.json()) as SiteContent;
      setContent(data);
      setMessage("Kaydedildi.");
    } catch (e) {
      alertUnlessAdminAuthError(e, "Kaydedilemedi");
    } finally {
      setSaving(false);
    }
  };

  const upload = async (field: string, file: File, highlightId?: string) => {
    setUploadingField(highlightId ? `${field}:${highlightId}` : field);
    setMessage("");
    try {
      const form = new FormData();
      form.set("field", field);
      form.set("file", file);
      if (highlightId) form.set("highlightId", highlightId);
      const res = await adminFetch("/api/admin/site/upload", {
        method: "POST",
        body: form,
      });
      const data = (await res.json()) as { content: SiteContent; error?: string };
      if (!res.ok) throw new Error(data.error || "Yükleme başarısız");
      setContent(data.content);
      setMessage("Görsel yüklendi.");
    } catch (e) {
      alertUnlessAdminAuthError(e, "Yükleme başarısız");
    } finally {
      setUploadingField(null);
    }
  };

  if (auth === null || (auth && loading && !content)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-950 text-zinc-400">
        Loading…
      </div>
    );
  }
  if (!auth || !content) return null;

  const tabs: { id: Tab; label: string }[] = [
    { id: "home", label: "Ana Sayfa" },
    { id: "catalog", label: "Katalog" },
    { id: "about", label: "Ben Kimim" },
    { id: "contact", label: "İletişim" },
    { id: "general", label: "Genel" },
  ];

  const addHighlight = () => {
    const h: SiteHighlight = {
      id: `h-${Date.now()}`,
      title: { tr: "", en: "" },
      body: { tr: "", en: "" },
      imageUrl: "",
    };
    setContent({
      ...content,
      about: { ...content.about, highlights: [...content.about.highlights, h] },
    });
  };

  return (
    <div className="min-h-screen bg-zinc-950 p-4 text-white md:p-8">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href="/admin" className="text-sm text-zinc-500 hover:text-zinc-300">
              ← Admin
            </Link>
            <h1 className="mt-1 text-2xl font-bold">Ana Website</h1>
            <p className="text-sm text-zinc-400">
              Metin ve görseller —{" "}
              <a href="/" target="_blank" rel="noreferrer" className="underline">
                siteyi aç
              </a>
            </p>
          </div>
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold disabled:opacity-50"
          >
            {saving ? "Kaydediliyor…" : "Kaydet"}
          </button>
        </div>

        {message ? <p className="mb-4 text-sm text-emerald-400">{message}</p> : null}

        <div className="mb-6 flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-full px-3 py-1.5 text-sm ${
                tab === t.id
                  ? "bg-white text-zinc-900"
                  : "border border-zinc-700 text-zinc-300"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="space-y-4">
          {tab === "general" ? (
            <>
              <label className="block text-sm">
                Marka adı
                <input
                  className="mt-1 w-full rounded border border-zinc-700 bg-zinc-900 px-3 py-2"
                  value={content.brand}
                  onChange={(e) => setContent({ ...content, brand: e.target.value })}
                />
              </label>
              <label className="block text-sm">
                E-posta
                <input
                  className="mt-1 w-full rounded border border-zinc-700 bg-zinc-900 px-3 py-2"
                  value={content.contact.email}
                  onChange={(e) =>
                    setContent({
                      ...content,
                      contact: { ...content.contact, email: e.target.value },
                    })
                  }
                />
              </label>
              <label className="block text-sm">
                Telefon
                <input
                  className="mt-1 w-full rounded border border-zinc-700 bg-zinc-900 px-3 py-2"
                  value={content.contact.phone}
                  onChange={(e) =>
                    setContent({
                      ...content,
                      contact: { ...content.contact, phone: e.target.value },
                    })
                  }
                />
              </label>
              <label className="block text-sm">
                WhatsApp (ülke kodu ile, örn. 908505327262)
                <input
                  className="mt-1 w-full rounded border border-zinc-700 bg-zinc-900 px-3 py-2"
                  value={content.contact.whatsapp}
                  onChange={(e) =>
                    setContent({
                      ...content,
                      contact: { ...content.contact, whatsapp: e.target.value },
                    })
                  }
                />
              </label>
              <label className="block text-sm">
                Instagram kullanıcı adı
                <input
                  className="mt-1 w-full rounded border border-zinc-700 bg-zinc-900 px-3 py-2"
                  value={content.contact.instagram}
                  onChange={(e) =>
                    setContent({
                      ...content,
                      contact: { ...content.contact, instagram: e.target.value },
                    })
                  }
                />
              </label>
              <label className="block text-sm">
                Instagram URL
                <input
                  className="mt-1 w-full rounded border border-zinc-700 bg-zinc-900 px-3 py-2"
                  value={content.contact.instagramUrl}
                  onChange={(e) =>
                    setContent({
                      ...content,
                      contact: { ...content.contact, instagramUrl: e.target.value },
                    })
                  }
                />
              </label>
              <label className="block text-sm">
                Adres
                <input
                  className="mt-1 w-full rounded border border-zinc-700 bg-zinc-900 px-3 py-2"
                  value={content.contact.address}
                  onChange={(e) =>
                    setContent({
                      ...content,
                      contact: { ...content.contact, address: e.target.value },
                    })
                  }
                />
              </label>
            </>
          ) : null}

          {tab === "home" ? (
            <>
              <LocFields
                label="Hero başlık"
                value={content.home.heroTitle}
                onChange={(v) =>
                  setContent({ ...content, home: { ...content.home, heroTitle: v } })
                }
                rows={2}
              />
              <LocFields
                label="Hero alt metin"
                value={content.home.heroSubtitle}
                onChange={(v) =>
                  setContent({ ...content, home: { ...content.home, heroSubtitle: v } })
                }
                rows={3}
              />
              <LocFields
                label="Hero buton"
                value={content.home.heroCta}
                onChange={(v) =>
                  setContent({ ...content, home: { ...content.home, heroCta: v } })
                }
                rows={1}
              />
              <ImageField
                label="Hero görsel"
                url={content.home.heroImage}
                uploading={uploadingField === "heroImage"}
                onUpload={(f) => void upload("heroImage", f)}
                onClear={() =>
                  setContent({ ...content, home: { ...content.home, heroImage: "" } })
                }
              />
              <LocFields
                label="Basın etiketi (VOGUE'da)"
                value={content.home.pressLabel}
                onChange={(v) =>
                  setContent({ ...content, home: { ...content.home, pressLabel: v } })
                }
                rows={1}
              />
              <LocFields
                label="Basın metni"
                value={content.home.pressBody}
                onChange={(v) =>
                  setContent({ ...content, home: { ...content.home, pressBody: v } })
                }
                rows={3}
              />
              <ImageField
                label="Basın / portre görsel"
                url={content.home.pressImage}
                uploading={uploadingField === "pressImage"}
                onUpload={(f) => void upload("pressImage", f)}
                onClear={() =>
                  setContent({ ...content, home: { ...content.home, pressImage: "" } })
                }
              />
              <ImageField
                label="Teaser görsel 1"
                url={content.home.teaserImage1}
                uploading={uploadingField === "teaserImage1"}
                onUpload={(f) => void upload("teaserImage1", f)}
                onClear={() =>
                  setContent({ ...content, home: { ...content.home, teaserImage1: "" } })
                }
              />
              <ImageField
                label="Teaser görsel 2"
                url={content.home.teaserImage2}
                uploading={uploadingField === "teaserImage2"}
                onUpload={(f) => void upload("teaserImage2", f)}
                onClear={() =>
                  setContent({ ...content, home: { ...content.home, teaserImage2: "" } })
                }
              />
              <LocFields
                label="Alt slogan"
                value={content.home.footerTagline}
                onChange={(v) =>
                  setContent({ ...content, home: { ...content.home, footerTagline: v } })
                }
                rows={1}
              />
            </>
          ) : null}

          {tab === "catalog" ? (
            <>
              <LocFields
                label="Başlık"
                value={content.catalog.title}
                onChange={(v) =>
                  setContent({ ...content, catalog: { ...content.catalog, title: v } })
                }
                rows={1}
              />
              <LocFields
                label="Giriş"
                value={content.catalog.intro}
                onChange={(v) =>
                  setContent({ ...content, catalog: { ...content.catalog, intro: v } })
                }
                rows={3}
              />
              <LocFields
                label="Özel projeler başlık"
                value={content.catalog.specialTitle}
                onChange={(v) =>
                  setContent({
                    ...content,
                    catalog: { ...content.catalog, specialTitle: v },
                  })
                }
                rows={1}
              />
              <LocFields
                label="Özel projeler metin"
                value={content.catalog.specialBody}
                onChange={(v) =>
                  setContent({
                    ...content,
                    catalog: { ...content.catalog, specialBody: v },
                  })
                }
                rows={3}
              />
              <LocFields
                label="Özel projeler buton"
                value={content.catalog.specialCta}
                onChange={(v) =>
                  setContent({
                    ...content,
                    catalog: { ...content.catalog, specialCta: v },
                  })
                }
                rows={1}
              />
              <ImageField
                label="Özel projeler arka plan"
                url={content.catalog.specialImage}
                uploading={uploadingField === "specialImage"}
                onUpload={(f) => void upload("specialImage", f)}
                onClear={() =>
                  setContent({
                    ...content,
                    catalog: { ...content.catalog, specialImage: "" },
                  })
                }
              />
              <p className="text-xs text-zinc-500">
                Katalog eserleri Admin → Artworks / Categories üzerinden yönetilir;
                sitede otomatik listelenir.
              </p>
            </>
          ) : null}

          {tab === "about" ? (
            <>
              <LocFields
                label="Başlık"
                value={content.about.title}
                onChange={(v) =>
                  setContent({ ...content, about: { ...content.about, title: v } })
                }
                rows={1}
              />
              <LocFields
                label="Giriş"
                value={content.about.intro}
                onChange={(v) =>
                  setContent({ ...content, about: { ...content.about, intro: v } })
                }
                rows={2}
              />
              <LocFields
                label="Biyografi (paragraflar arası boş satır)"
                value={content.about.body}
                onChange={(v) =>
                  setContent({ ...content, about: { ...content.about, body: v } })
                }
                rows={12}
              />
              <ImageField
                label="Portre"
                url={content.about.portraitImage}
                uploading={uploadingField === "portraitImage"}
                onUpload={(f) => void upload("portraitImage", f)}
                onClear={() =>
                  setContent({
                    ...content,
                    about: { ...content.about, portraitImage: "" },
                  })
                }
              />
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">Öne çıkanlar</h2>
                <button
                  type="button"
                  onClick={addHighlight}
                  className="rounded border border-zinc-700 px-3 py-1 text-xs"
                >
                  + Ekle
                </button>
              </div>
              {content.about.highlights.map((h, idx) => (
                <div key={h.id} className="space-y-3 rounded-xl border border-zinc-800 p-3">
                  <div className="flex justify-between">
                    <span className="text-xs text-zinc-500">#{idx + 1}</span>
                    <button
                      type="button"
                      className="text-xs text-red-300"
                      onClick={() =>
                        setContent({
                          ...content,
                          about: {
                            ...content.about,
                            highlights: content.about.highlights.filter((x) => x.id !== h.id),
                          },
                        })
                      }
                    >
                      Sil
                    </button>
                  </div>
                  <LocFields
                    label="Başlık"
                    value={h.title}
                    onChange={(v) => {
                      const highlights = content.about.highlights.map((x) =>
                        x.id === h.id ? { ...x, title: v } : x
                      );
                      setContent({
                        ...content,
                        about: { ...content.about, highlights },
                      });
                    }}
                    rows={1}
                  />
                  <LocFields
                    label="Metin"
                    value={h.body}
                    onChange={(v) => {
                      const highlights = content.about.highlights.map((x) =>
                        x.id === h.id ? { ...x, body: v } : x
                      );
                      setContent({
                        ...content,
                        about: { ...content.about, highlights },
                      });
                    }}
                    rows={2}
                  />
                  <ImageField
                    label="Görsel"
                    url={h.imageUrl}
                    uploading={uploadingField === `highlightImage:${h.id}`}
                    onUpload={(f) => void upload("highlightImage", f, h.id)}
                    onClear={() => {
                      const highlights = content.about.highlights.map((x) =>
                        x.id === h.id ? { ...x, imageUrl: "" } : x
                      );
                      setContent({
                        ...content,
                        about: { ...content.about, highlights },
                      });
                    }}
                  />
                </div>
              ))}
            </>
          ) : null}

          {tab === "contact" ? (
            <>
              <LocFields
                label="Sayfa başlığı"
                value={content.contactPage.title}
                onChange={(v) =>
                  setContent({
                    ...content,
                    contactPage: { ...content.contactPage, title: v },
                  })
                }
                rows={1}
              />
              <LocFields
                label="Giriş"
                value={content.contactPage.intro}
                onChange={(v) =>
                  setContent({
                    ...content,
                    contactPage: { ...content.contactPage, intro: v },
                  })
                }
                rows={3}
              />
              <LocFields
                label="Not"
                value={content.contactPage.formNote}
                onChange={(v) =>
                  setContent({
                    ...content,
                    contactPage: { ...content.contactPage, formNote: v },
                  })
                }
                rows={2}
              />
              <p className="text-xs text-zinc-500">
                Telefon / e-posta / WhatsApp için Genel sekmesini kullanın.
              </p>
            </>
          ) : null}
        </div>

        <div className="sticky bottom-4 mt-8">
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className="w-full rounded-xl bg-emerald-600 py-3 font-semibold shadow-lg disabled:opacity-50"
          >
            {saving ? "Kaydediliyor…" : "Değişiklikleri Kaydet"}
          </button>
        </div>
      </div>
    </div>
  );
}
