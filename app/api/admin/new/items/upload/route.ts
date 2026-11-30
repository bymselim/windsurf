import { NextRequest, NextResponse } from "next/server";
import { createHash, randomUUID } from "crypto";
import sharp from "sharp";
import { verifyAdminAuth } from "@/lib/admin-auth-server";
import { isR2Configured, uploadPublicMedia } from "@/lib/object-storage";
import {
  readNewCatalogConfig,
  writeNewCatalogConfig,
} from "@/lib/new-catalog-io";
import type { NewCatalogItem } from "@/lib/new-catalog-types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_BYTES = 20 * 1024 * 1024;
const VIDEO_EXT = /\.(mp4|webm|mov|ogg)$/i;

function safePathSegment(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-zA-Z0-9._\-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^\.+/, "")
    .slice(0, 120);
}

/** POST multipart: files + categoryId → New Katalog items (artworks’e yazmaz). */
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

  const categoryId =
    typeof form.get("categoryId") === "string"
      ? String(form.get("categoryId")).trim()
      : "";
  if (!categoryId) {
    return NextResponse.json({ error: "categoryId gerekli" }, { status: 400 });
  }

  const files = form.getAll("files").filter((x): x is File => x instanceof File);
  if (files.length === 0) {
    return NextResponse.json({ error: "Dosya gerekli" }, { status: 400 });
  }

  const catalog = await readNewCatalogConfig();
  const cat = catalog.categories.find((c) => c.id === categoryId);
  if (!cat) {
    return NextResponse.json({ error: "Kategori bulunamadı" }, { status: 404 });
  }

  const folder = safePathSegment(cat.name) || "new-catalog";
  const created: NewCatalogItem[] = [];
  const errors: string[] = [];
  const seenHashes = new Set<string>();

  for (const file of files) {
    try {
      const buf = Buffer.from(await file.arrayBuffer());
      if (!buf.length) {
        errors.push(`${file.name}: boş dosya`);
        continue;
      }
      if (buf.length > MAX_BYTES) {
        errors.push(`${file.name}: çok büyük`);
        continue;
      }

      const contentHash = createHash("sha256").update(buf).digest("hex");
      if (seenHashes.has(contentHash)) continue;
      seenHashes.add(contentHash);

      const isVideo =
        (file.type || "").startsWith("video/") || VIDEO_EXT.test(file.name);
      let uploadBuf: Buffer = buf;
      let contentType = file.type || "application/octet-stream";
      let filename = safePathSegment(file.name || "file") || `file-${randomUUID().slice(0, 8)}`;

      let thumbUrl: string | undefined;

      if (!isVideo && (file.type || "").startsWith("image/")) {
        try {
          const resized = await sharp(buf)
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
          contentType = "image/jpeg";
          filename = `${filename.replace(/\.[^.]+$/, "") || "img"}.jpg`;

          const thumb = await sharp(buf)
            .rotate()
            .resize({ width: 512, withoutEnlargement: true })
            .jpeg({ quality: 82, mozjpeg: true })
            .toBuffer();
          const thumbRes = await uploadPublicMedia(
            `artworks/new-catalog/${folder}`,
            `thumb-${randomUUID().slice(0, 8)}.jpg`,
            Buffer.from(thumb),
            "image/jpeg"
          );
          thumbUrl = thumbRes.url;
        } catch {
          // keep original buffer
        }
      }

      const uploaded = await uploadPublicMedia(
        `artworks/new-catalog/${folder}`,
        `${randomUUID().slice(0, 8)}-${filename}`,
        uploadBuf,
        contentType
      );

      const titleFromFile = (file.name || "")
        .replace(/\.[^.]+$/, "")
        .replace(/[-_]+/g, " ")
        .trim();

      const item: NewCatalogItem = {
        id: randomUUID(),
        title: titleFromFile || cat.name,
        imageUrl: uploaded.url,
        thumbnailUrl: thumbUrl,
        dimensions: undefined,
        mediaType: isVideo ? "video" : "image",
        categoryId,
      };
      created.push(item);
    } catch (e) {
      errors.push(
        `${file.name}: ${e instanceof Error ? e.message : "yükleme hatası"}`
      );
    }
  }

  if (created.length === 0) {
    return NextResponse.json(
      {
        error: errors[0] || "Yeni öğe oluşmadı",
        errors,
        createdItems: [],
      },
      { status: 400 }
    );
  }

  const createdIds = created.map((i) => i.id);
  /** Yeni fotolar başa; mevcut kapak (#1) yerinde kalır. */
  const prependKeepingCover = (existing: string[], incoming: string[]) => {
    const uniqueIncoming = incoming.filter(
      (id, i, arr) => arr.indexOf(id) === i && !existing.includes(id)
    );
    if (!uniqueIncoming.length) return existing;
    if (existing.length === 0) return uniqueIncoming;
    const [cover, ...rest] = existing;
    return [cover, ...uniqueIncoming, ...rest];
  };

  const next = {
    ...catalog,
    // Yeni item kayıtları listenin başına (picker’da üstte)
    items: [...created, ...catalog.items],
    categories: catalog.categories.map((c) =>
      c.id === categoryId
        ? {
            ...c,
            enabled: true,
            selectedArtworkIds: prependKeepingCover(
              c.selectedArtworkIds,
              createdIds
            ),
          }
        : c
    ),
  };

  const saved = await writeNewCatalogConfig(next);
  return NextResponse.json({
    catalog: saved,
    createdItems: created,
    errors,
  });
}
