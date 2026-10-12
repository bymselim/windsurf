import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import sharp from "sharp";
import { verifyAdminAuth } from "@/lib/admin-auth-server";
import { isR2Configured, uploadPublicMedia } from "@/lib/object-storage";
import { readSiteContent, writeSiteContent } from "@/lib/site-content-io";
import type { SiteContent } from "@/lib/site-content-types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_IMAGE_BYTES = 12 * 1024 * 1024;

const FIELD_SETTERS: Record<
  string,
  (content: SiteContent, url: string, highlightId?: string) => void
> = {
  heroImage: (c, url) => {
    c.home.heroImage = url;
  },
  pressImage: (c, url) => {
    c.home.pressImage = url;
  },
  teaserImage1: (c, url) => {
    c.home.teaserImage1 = url;
  },
  teaserImage2: (c, url) => {
    c.home.teaserImage2 = url;
  },
  specialImage: (c, url) => {
    c.catalog.specialImage = url;
  },
  portraitImage: (c, url) => {
    c.about.portraitImage = url;
  },
  highlightImage: (c, url, highlightId) => {
    const h = c.about.highlights.find((x) => x.id === highlightId);
    if (h) h.imageUrl = url;
  },
};

export async function POST(request: NextRequest) {
  if (!(await verifyAdminAuth(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isR2Configured()) {
    return NextResponse.json(
      {
        error:
          "Medya depolama (R2) yapılandırılmamış. Vercel ortam değişkenlerini kontrol edin.",
      },
      { status: 503 }
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid multipart form" }, { status: 400 });
  }

  const field = String(form.get("field") ?? "").trim();
  const highlightId = String(form.get("highlightId") ?? "").trim();
  const file = form.get("file");

  if (!field || !FIELD_SETTERS[field]) {
    return NextResponse.json({ error: "Geçersiz alan" }, { status: 400 });
  }
  if (field === "highlightImage" && !highlightId) {
    return NextResponse.json({ error: "highlightId gerekli" }, { status: 400 });
  }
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

  const safeName = `${field}-${randomUUID().slice(0, 8)}.jpg`;
  let url: string;
  try {
    const uploaded = await uploadPublicMedia(
      "artworks/brand-site",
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

  const content = await readSiteContent();
  FIELD_SETTERS[field](content, url, highlightId || undefined);
  const saved = await writeSiteContent(content);
  return NextResponse.json({ url, content: saved });
}
