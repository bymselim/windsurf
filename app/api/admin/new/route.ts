import { NextRequest, NextResponse } from "next/server";
import { verifyAdminAuth } from "@/lib/admin-auth-server";
import {
  ensureUncategorizedInCatalog,
  hydrateMissingSelectedItems,
  importArtworksIntoNewCatalog,
  normalizeNewCatalog,
  readNewCatalogConfig,
  writeNewCatalogConfig,
} from "@/lib/new-catalog-io";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!(await verifyAdminAuth(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let current = ensureUncategorizedInCatalog(await readNewCatalogConfig());
  const hydrated = await hydrateMissingSelectedItems(current);
  current = hydrated.config;
  if (hydrated.changed) {
    current = await writeNewCatalogConfig(current);
  }
  return NextResponse.json(current);
}

export async function PUT(request: NextRequest) {
  if (!(await verifyAdminAuth(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const action =
    body && typeof body === "object"
      ? String((body as Record<string, unknown>).action ?? "")
      : "";

  if (action === "sync-categories" || action === "import-artworks") {
    const current = await readNewCatalogConfig();
    const imported = await importArtworksIntoNewCatalog(current);
    const saved = await writeNewCatalogConfig(imported);
    return NextResponse.json(saved);
  }

  const normalized = normalizeNewCatalog(body);
  if (!normalized) {
    return NextResponse.json({ error: "Invalid catalog" }, { status: 400 });
  }

  const saved = await writeNewCatalogConfig(normalized);
  return NextResponse.json(saved);
}
