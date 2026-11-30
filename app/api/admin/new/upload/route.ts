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

/** POST multipart: file → katalog kapak (heroImage) */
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

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Dosya gerekli" }, { status: 400 });
  }

  const raw = Buffer.from(await file.arrayBuffer());
  if (!raw.length) {
    return NextResponse.json({ error: "Dosya boş" }, { status: 400 });
  }
  if (raw.length > MAX_IMAGE_BYTES) {
    return NextResponse.json({ error: "Dosya çok büyük (en fazla 12 MB)" }, { status: 400 });
  }

  let uploadBuf: Buffer;
  try {
    uploadBuf = await sharp(raw)
      .rotate()
      .resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 88, mozjpeg: true })
      .toBuffer();
  } catch {
    return NextResponse.json(
      { error: "Görsel okunamadı. JPG/PNG/WEBP deneyin." },
      { status: 400 }
    );
  }

  const safeName = `hero-${randomUUID().slice(0, 8)}.jpg`;
  let url: string;
  try {
    const uploaded = await uploadPublicMedia(
      "artworks/new-catalog",
      safeName,
      uploadBuf,
      "image/jpeg"
    );
    url = uploaded.url;
  } catch (e) {
    return NextResponse.json(
      {
        error:
          e instanceof Error
            ? `Yükleme başarısız: ${e.message}`
            : "Yükleme başarısız",
      },
      { status: 502 }
    );
  }

  const catalog = await readNewCatalogConfig();
  catalog.heroImage = url;
  const saved = await writeNewCatalogConfig(catalog);
  return NextResponse.json({ url, catalog: saved });
}
