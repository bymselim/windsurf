/**
 * Yeni sabit giriş formatı:
 * - Turkish: "ms" + herhangi 2 rakam => toplam 4 karakter (örn: ms11, ms56)
 * - International: "yms" + herhangi 2 rakam => toplam 5 karakter (örn: yms12, yms99)
 */

export type GalleryType = "turkish" | "international";

export function computePasswordFromPhone(
  _phone: string,
  gallery: GalleryType = "turkish"
): string {
  return gallery === "international" ? "yms00" : "ms00";
}

export function getReversePassword(
  normalPassword: string,
  gallery: GalleryType = "turkish"
): string {
  // Geriye uyumluluk için tutuldu; yeni formatta ters şifre yok.
  if (gallery === "international") return normalPassword.startsWith("yms") ? normalPassword : "yms00";
  return normalPassword.startsWith("ms") ? normalPassword : "ms00";
}

export function validateGatePassword(
  _phone: string,
  password: string,
  gallery: GalleryType = "turkish"
): boolean {
  const p = String(password ?? "").trim().toLowerCase();
  if (!p) return false;
  if (gallery === "international") return /^yms\d{2}$/i.test(p);
  return /^ms\d{2}$/i.test(p);
}
