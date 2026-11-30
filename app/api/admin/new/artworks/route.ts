import { NextRequest, NextResponse } from "next/server";
import { verifyAdminAuth } from "@/lib/admin-auth-server";
import {
  listItemsForCategory,
  readNewCatalogConfig,
} from "@/lib/new-catalog-io";

export const dynamic = "force-dynamic";

/** Geriye uyumluluk: kategori adı veya id ile New Katalog items listeler. */
export async function GET(request: NextRequest) {
  if (!(await verifyAdminAuth(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const category =
    request.nextUrl.searchParams.get("category")?.trim() || "";
  const categoryId =
    request.nextUrl.searchParams.get("categoryId")?.trim() || "";
  if (!category && !categoryId) {
    return NextResponse.json(
      { error: "category veya categoryId gerekli" },
      { status: 400 }
    );
  }

  const catalog = await readNewCatalogConfig();
  const cat = categoryId
    ? catalog.categories.find((c) => c.id === categoryId)
    : catalog.categories.find(
        (c) => c.name.trim().toLowerCase() === category.toLowerCase()
      );
  if (!cat) {
    return NextResponse.json({ artworks: [] });
  }
  return NextResponse.json({
    artworks: listItemsForCategory(catalog, cat.id),
  });
}
