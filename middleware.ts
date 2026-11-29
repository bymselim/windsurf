import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { verifySessionToken } from "@/lib/auth";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get("gallery_session")?.value;

  // New Katalog — giriş zorunlu (artworks yerine)
  if (pathname === "/new" || pathname.startsWith("/new/")) {
    const payload = token ? await verifySessionToken(token) : null;
    if (!payload || (payload.gallery !== "turkish" && payload.gallery !== "international")) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return NextResponse.next();
  }

  // Eski masonry galeriler → New Katalog
  if (pathname.startsWith("/turkish/gallery")) {
    const payload = token ? await verifySessionToken(token) : null;
    if (!payload || payload.gallery !== "turkish") {
      return NextResponse.redirect(new URL("/turkish", request.url));
    }
    return NextResponse.redirect(new URL("/new", request.url));
  }

  if (pathname.startsWith("/international/gallery")) {
    const payload = token ? await verifySessionToken(token) : null;
    if (!payload || payload.gallery !== "international") {
      return NextResponse.redirect(new URL("/international", request.url));
    }
    return NextResponse.redirect(new URL("/new", request.url));
  }

  if (pathname === "/gallery" || pathname.startsWith("/gallery/")) {
    if (!token) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    const payload = await verifySessionToken(token);
    if (!payload) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return NextResponse.redirect(new URL("/new", request.url));
  }

  if (pathname === "/erp" || pathname.startsWith("/erp/")) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.replace(/^\/erp/i, "/ERP");
    return NextResponse.rewrite(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/new",
    "/new/:path*",
    "/gallery",
    "/gallery/:path*",
    "/turkish/gallery",
    "/turkish/gallery/:path*",
    "/international/gallery",
    "/international/gallery/:path*",
    "/erp",
    "/erp/:path*",
  ],
};
