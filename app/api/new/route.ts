import { NextRequest, NextResponse } from "next/server";
import { buildNewCatalogPublic } from "@/lib/new-catalog-io";
import { verifySessionToken } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const token = request.cookies.get("gallery_session")?.value;
  const session = token ? await verifySessionToken(token) : null;
  const viewerGallery =
    session?.gallery === "international"
      ? "international"
      : session?.gallery === "turkish"
        ? "turkish"
        : "public";
  const catalog = await buildNewCatalogPublic(viewerGallery);
  return NextResponse.json(catalog, {
    headers: {
      "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120",
    },
  });
}
