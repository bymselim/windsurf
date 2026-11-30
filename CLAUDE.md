# CLAUDE.md — yenisistem / Melike Sevinç Gallery

Before changing code, read **`docs/CLAUDE-GECIS-PROTOKOLU.md`** (full architecture, product decisions, auth, New Katalog, version bump).

## Absolute current product rules

- Primary VIP catalog is **`/new`** (gated). Old masonry galleries redirect to `/new`.
- **New Katalog is independent of Artworks**: owns `items[]` + categories (rename/title/upload in `/admin/new`). Artworks remains for now; use “Artworks’ten içe aktar” one-way copy. Do not make `/new` resolve live from artworks.
- Gate passwords: TR `ms`+2 digits; International `yms`+2 digits (`lib/gate-password.ts`).
- `/new` prices come only from **`/admin/new` category `priceVariants`**. TR session = TRY only; INT = USD only.
- Slider: single photo, then 4-up collage, repeat.
- Bump `package.json` + lockfile version before every push. Do not edit `lib/app-version.ts`.
- Prefer `verifyAdminAuth` + `adminFetch` for admin APIs.
- Do not resurrect the reverted colorful brand homepage as `/`.

User speaks Turkish. Commit/push only when asked.
