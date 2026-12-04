# Claude’a Geçiş Protokolü — Melike Sevinç / yenisistem

Bu dosya, Cursor’dan Claude’a (Claude.ai, Claude Code veya başka bir Claude oturumu) geçerken **Claude’un bilmesi gereken her şeyi** içerir.  
Aşağıdaki **“Oturum açılış metni”** bölümünü Claude’a ilk mesaj olarak yapıştır; ardından bu dosyanın tamamını veya ilgili bölümleri ekle.

**Repo:** `yenisistem` (GitHub: `bymselim/windsurf`)  
**Canlı:** Vercel  
**Güncel sürüm (yaklaşık):** `package.json` → `version` (ör. 2.9.1)  
**Dil:** Kullanıcı Türkçe konuşur; kod/yorumlar karışık TR/EN olabilir.

---

## 1) Claude’a oturum açılış metni (kopyala-yapıştır)

```
Sen bu repoda çalışan coding agent’sın. Proje: Melike Sevinç luxury art gallery (Next.js 14 App Router, TypeScript, Tailwind).

ÖNEMLİ ÜRÜN KARARI (2026-11):
- Asıl VIP katalog artık /new (New Katalog). Eski masonry artworks galerisi (/turkish/gallery, /international/gallery) yerine kullanılıyor; middleware bu eski yolları /new’e yönlendirir.
- /new giriş zorunlu: geçerli gallery_session cookie (turkish | international) yoksa /’ye redirect.
- Akış: / → TR veya International seç → AuthGate şifre → /new.
- Şifre (lib/gate-password.ts): TR = ms + 2 rakam (ms11, ms56…); International = yms + 2 rakam (yms12, yms99…). Eski telefon/ay algoritması KALDIRILDI.
- /new fiyatları SADECE /admin/new kategori priceVariants’tan gelir (eski artworks fiyat listesine güvenme). TR oturumda sadece TRY, foreign oturumda sadece USD.
- /new slider: tek foto → 4’lü kolaj → tek foto → 4’lü kolaj (5’er grup).
- Mobil /new: foto oranını koru (contain); sabit yatay kırpma yok.

KURALLAR:
1) Her push öncesi package.json + package-lock.json version bump (patch default). lib/app-version.ts’e dokunma.
2) Push/commit sadece kullanıcı isterse.
3) Admin API’lerde verifyAdminAuth / adminFetch kullan; sadece cookie kontrolü yetmez (x-admin-password fallback).
4) Veri: KV/Redis öncelikli (lib/kv-adapter.ts), yoksa lib/data/*.json.
5) Medya: Cloudflare R2 (lib/object-storage.ts). Görseller Next image proxy / displayMediaSrc (lib/tanidikalan-media.ts).
6) Mevcut pattern’i kopyala (tanidikalan / new-catalog IO + admin). Dar diff; alakasız refactor yok.
7) Renkli brand website denemesi (v2.7.0) REVERT edildi — ana site olarak geri getirme.
8) Secret/.env commit etme.

İşe başlamadan docs/CLAUDE-GECIS-PROTOKOLU.md ve ilgili kaynak dosyaları oku. Sonra sadece istediğim değişikliği yap.
```

---

## 2) Claude’a mutlaka vermen gereken bilgiler

### Her oturumda
| Bilgi | Neden |
|--------|--------|
| Bu protokol dosyası (`docs/CLAUDE-GECIS-PROTOKOLU.md`) | Mimari + kurallar |
| Ne istediğin (1–3 cümle) | Kapsamı dar tutar |
| Hangi URL/ekran (`/new`, `/admin/new`, giriş…) | Doğru dosyaya gider |
| Varsa hata metni / ekran görüntüsü | Debug |

### İlk oturumda veya büyük işlerde ekstra
| Bilgi | Not |
|--------|------|
| `package.json` version | Deploy ile uyum |
| `git log -10 --oneline` | Son kararlar |
| İlgili dosya path’leri | Aşağıdaki harita |
| Env değişkeni **isimleri** (değer değil) | `.env.local.example` |
| “Push isterim / istemem” | Commit/push kuralı |

### Asla Claude sohbetine yapıştırma
- `.env.local`, admin şifreleri, JWT_SECRET, R2 secret key’ler
- Gerçek müşteri telefon/log dump’ları (gerekirse anonimleştir)

---

## 3) Stack

- **Next.js 14** App Router, **React 18**, **TypeScript**, **Tailwind**
- Deploy: **Vercel**
- Session: **JWT** (`jose`) → httpOnly cookie `gallery_session`
- Storage: **Vercel KV / Redis** (`lib/kv-adapter.ts`) + fallback JSON `lib/data/`
- Images: **Cloudflare R2** + `sharp` upload; browser’da `_next/image` / `displayMediaSrc`
- Admin UI: client pages + `adminFetch` (`lib/admin-auth-client.ts`)
- Forms: react-hook-form + zod (AuthGate)

---

## 4) Ürün yüzeyleri (ne ne işe yarar)

### Ana VIP akış (aktif)
| Route | Rol |
|--------|-----|
| `/` | Dil seçimi: TR / International |
| `/turkish` | AuthGate `gallery="turkish"` |
| `/international` | AuthGate `gallery="international"` |
| `/new` | **Asıl katalog** (giriş sonrası). Middleware korumalı |
| `/admin/new` | New Katalog CMS: kategori seçimi, tick foto, **fiyat varyantları**, % zam |

### Eski / yardımcı
| Route | Rol |
|--------|-----|
| `/turkish/gallery`, `/international/gallery`, `/gallery` | Eski masonry; middleware → `/new` |
| `/admin/artworks`, `/admin/categories`, `/admin/uploads` | Medya kütüphanesi (New Katalog foto kaynağı); fiyatın tek kaynağı artık değil |
| `/tanidikalan` | Ayrı sergi kataloğu (public CMS) |
| `/verify-your-art` | Sertifika PIN doğrulama |
| `/admin`, `/ERP` | Admin dashboard + ERP |
| `/vadmin` | Sertifika yönetimi (ayrı şifre) |
| `/muh` | ERP yansıması (salt okunur): sipariş toplam/kapora/tahsilat × `settings.muhMultiplier` (varsayılan 1.5; ERP → Tanımlamalar’dan ayarlanır). Veri `GET /api/admin/erp?mirror=1` ile sunucuda çarpılır, asıl veri değişmez |
| `/ozel` | Özel giriş (SelimGate) → `/new` (`/selim` buraya yönlenir) |
| Brand site (home/katalog/ben-kimim…) | **Revert edildi** — tekrar ekleme |

---

## 5) Giriş / şifre / log

### Şifre (`lib/gate-password.ts`)
- **TR:** `/^ms\d{2}$/i` → `ms00`…`ms99`
- **INT:** `/^yms\d{2}$/i` → `yms00`…`yms99`
- `app/api/auth/route.ts`: `validateGatePassword` **her zaman** uygulanır (eski “şifre yoksa geç” yolu kapalı).

### Session (`lib/auth.ts`)
- Cookie: `gallery_session`
- Payload: `name`, `gallery` (`turkish` \| `international`), `logId`

### Middleware (`middleware.ts`)
- `/new` → geçerli session + gallery zorunlu; yoksa `/`
- Eski gallery path’leri → session varsa `/new`, yoksa ilgili gate

### Loglar
- Gate: `lib/gate-log.ts` → admin `/admin/gate-logs`
- Access: `lib/access-log.ts` → `/admin/access-logs`
- Auth başarılı girişte gate log yazılır

### Admin auth
- Cookie `admin_session=1` **veya** header `x-admin-password`
- Client: `adminFetch` / `verifyAdminAuth`
- Artworks yüzde zam bug’u: cookie-only API + headersız fetch → Unauthorized. Düzeltme pattern’i: `verifyAdminAuth` + `adminFetch`

---

## 6) New Katalog mimarisi (odak)

### Dosyalar
| Dosya | İş |
|--------|-----|
| `lib/new-catalog-types.ts` | Config / public / priceVariant tipleri |
| `lib/new-catalog-io.ts` | KV+JSON IO, sync categories, `buildNewCatalogPublic` |
| `lib/data/new-catalog.json` | Seed |
| `app/api/new/route.ts` | Public GET; session → TRY/USD |
| `app/api/admin/new/route.ts` | Admin GET/PUT + `sync-categories` |
| `app/api/admin/new/artworks/route.ts` | Kategori picker listesi |
| `components/new-catalog/NewCatalogApp.tsx` | UI: hero, kategori listesi, swipe, kolaj, fiyat |
| `app/tanidikalan/tanidikalan.css` | Ortak katalog CSS (+ mobil natural + collage) |
| `app/admin/new/page.tsx` | Admin UI + fiyat listesi tablosu + % |

### Fiyat modeli
- Kaynak: **kategori `priceVariants[]`** (`size`, `sizeEN?`, `priceTRY`, `priceUSD?`)
- Eser başına artworks fiyatına fallback **kullanılmamalı** (ürün kararı: her şey `/admin/new`)
- `priceNote`: “Farklı ölçüler ve renkler için talep…” — adminden düzenlenir, public’te gösterilir
- Session `turkish` → sadece TL; `international` → sadece USD

### Slider protokolü
Her 5 eserde: 1 tekli slayt + sonraki 4 kolaj slaytı; tekrar. Dot/scroll sayımı slayt bazlı.

### Foto kaynağı
New Katalog **bağımsız**: `config.items[]` (title, imageUrl, categoryId…) + kategori `selectedArtworkIds`. `/new` artworks’e canlı bakmaz. Artworks’ten one-way: admin “Artworks’ten içe aktar”. Kategori adı / foto başlığı `/admin/new` içinde düzenlenir.

---

## 7) Veri / storage pattern (kopyala)

Standart CMS pattern (tanidikalan / new):
1. `*-types.ts` — tipler
2. `*-io.ts` — `normalize*`, `read*` (KV timeout → seed JSON), `write*` (KV veya file)
3. `app/api/...` public GET
4. `app/api/admin/...` GET/PUT + `verifyAdminAuth`
5. Upload varsa Sharp → JPEG → R2 (`uploadPublicMedia`)
6. Admin page: `verifyAdminSession` + `adminFetch`

KV key örnekleri:
- `luxury_gallery:new_catalog`
- `luxury_gallery:artworks`
- `luxury_gallery:categories`
- `luxury_gallery:tanidikalan`
- `luxury_gallery:settings`
- `luxury_gallery:gate_logs`

---

## 8) Version bump (zorunlu)

Push öncesi:
1. `package.json` → `version` +1 (patch default)
2. `package-lock.json` root + `packages[""].version`
3. `lib/app-version.ts` **dokunma**
4. Aynı commit’te veya push öncesi son commit’te

Minor: yeni kullanıcı yüzü / tab. Major: breaking.

---

## 9) Claude’un yapmaması gerekenler

- Renkli public brand website’i ana `/` yapmak (revert edildi, kullanıcı beğenmedi)
- `/new`’i tekrar public açmak (gate’siz)
- Eski telefon/ay şifre algoritmasını geri getirmek
- Admin API’lerde sadece `admin_session` cookie kontrolü
- Secret commit / force push / `--no-verify` (kullanıcı istemedikçe)
- Alakasız büyük refactor, istenmeyen markdown dosyası yağmuru
- `lib/app-version.ts` manuel version yazmak

---

## 10) Sık işler → hangi dosya

| İstek | Başla |
|--------|--------|
| Giriş şifre kuralı | `lib/gate-password.ts`, `app/api/auth/route.ts` |
| Giriş sonrası yön | `app/api/auth/route.ts`, `components/AuthGate.tsx`, `middleware.ts` |
| /new UI / swipe / kolaj | `components/new-catalog/NewCatalogApp.tsx`, `tanidikalan.css` |
| /new fiyat / % zam | `app/admin/new/page.tsx`, `lib/new-catalog-*` |
| TR/USD gösterim | `app/api/new/route.ts`, `lib/new-catalog-io.ts` |
| Artworks admin / % zam | `app/admin/artworks/page.tsx`, `app/api/admin/artworks/*` |
| R2 / görsel | `lib/object-storage.ts`, `lib/tanidikalan-media.ts` |
| Admin menü | `app/admin/page.tsx` |
| ERP | `components/erp/*`, `lib/erp/*` |

---

## 11) Ortam değişkenleri (isimler)

Kaynak: `.env.local.example`  
Önemli olanlar: `JWT_SECRET`, `ADMIN_PASSWORD`, `VADMIN_PASSWORD`, `REDIS_URL` / KV, `R2_*`, `NEXT_PUBLIC_R2_IMAGE_HOST`, `NEXT_PUBLIC_WHATSAPP_NUMBER`, `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_INSTAGRAM*`.

Değerleri Claude’a verme; “R2 yapılandırılmış mı?” diye sor.

---

## 12) Son ürün kararları (kronoloji özeti)

1. Tanıdık Alan + New Katalog CMS’leri eklendi.
2. Brand renkli website denendi → **revert**.
3. Artworks `%` zam Unauthorized → `verifyAdminAuth` + `adminFetch`.
4. `/new` mobil oran `contain`.
5. `/new` tekli+4’lü kolaj; kategori fiyat varyantları; yeni şifre `ms##`/`yms##`.
6. Fiyat kaynağı tamamen `/admin/new`; TR=TL / INT=USD; priceNote.
7. **`/new` giriş zorunlu; artworks galerisi yerine `/new`** (v2.9.1).

---

## 13) Claude’a görev verirken şablon

```
Bağlam: docs/CLAUDE-GECIS-PROTOKOLU.md geçerli.
Görev: [ne]
Ekran/URL: [örn. /admin/new]
Kabul kriteri: [örn. kaydet sonrası fiyat listesinde görünsün]
Push: [evet / hayır]
Dokunma: [örn. ERP’ye dokunma]
```

---

## 14) Hızlı doğrulama checklist

- [ ] `npx tsc --noEmit` temiz
- [ ] `/` → TR/INT gate → şifre → `/new` açılıyor
- [ ] `/new` cookie’siz → `/` redirect
- [ ] TR session’da sadece ₺, INT’te sadece $
- [ ] Admin `/admin/new` fiyat varyant + % + kaydet
- [ ] Push varsa version bump yapıldı

---

*Bu protokol, Cursor oturumlarındaki kararlarla senkron tutulmalıdır. Büyük ürün kararı değişince bu dosyayı güncelle.*
