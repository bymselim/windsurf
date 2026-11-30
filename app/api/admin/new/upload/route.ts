import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import sharp from "sharp";
import { verifyAdminAuth } from "@/lib/admin-auth-server";
import { isR2Configured, uploadPublicMedia } from "@/lib/object-storage";
import {
  readNewCatalogConfig,
  writeNewCatalogConfig,
} from "@/lib/new-catalog-io";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_IMAGE_BYTES = 12 * 1024 * 1024;

/** POST multipart: file(s) → katalog kapak listesine ekle (heroImages). */
export async function POST(request: NextRequest) {
  if (!(await verifyAdminAuth(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isR2Configured()) {
    return NextResponse.json(
      { error: "Medya depolama (R2) yapılandırılmamış." },
      { status: 503 }
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid multipart form" }, { status: 400 });
  }

  const files = [
    ...form.getAll("files"),
    ...form.getAll("file"),
  ].filter((x): x is File => x instanceof File);

  if (files.length === 0) {
    return NextResponse.json({ error: "Dosya gerekli" }, { status: 400 });
  }

  const urls: string[] = [];
  const errors: string[] = [];

  for (const file of files) {
    try {
      const raw = Buffer.from(await file.arrayBuffer());
      if (!raw.length) {
        errors.push(`${file.name}: boş`);
        continue;
      }
      if (raw.length > MAX_IMAGE_BYTES) {
        errors.push(`${file.name}: çok büyük`);
        continue;
      }

      let uploadBuf: Buffer;
      try {
        const resized = await sharp(raw)
          .rotate()
          .resize({
            width: 2400,
            height: 2400,
            fit: "inside",
            withoutEnlargement: true,
          })
          .jpeg({ quality: 88, mozjpeg: true })
          .toBuffer();
        uploadBuf = Buffer.from(resized);
      } catch {
        errors.push(`${file.name}: görsel okunamadı`);
        continue;
      }

      const safeName = `hero-${randomUUID().slice(0, 8)}.jpg`;
      const uploaded = await uploadPublicMedia(
        "artworks/new-catalog",
        safeName,
        uploadBuf,
        "image/jpeg"
      );
      urls.push(uploaded.url);
    } catch (e) {
      errors.push(
        `${file.name}: ${e instanceof Error ? e.message : "yükleme hatası"}`
      );
    }
  }

  if (urls.length === 0) {
    return NextResponse.json(
      { error: errors[0] || "Yükleme başarısız", errors },
      { status: 400 }
    );
  }

  const catalog = await readNewCatalogConfig();
  const heroImages = Array.from(
    new Set([...(catalog.heroImages ?? []), ...urls])
  );
  catalog.heroImages = heroImages;
  catalog.heroImage = heroImages[0] || "";
  const saved = await writeNewCatalogConfig(catalog);
  return NextResponse.json({ urls, catalog: saved, errors });
}
