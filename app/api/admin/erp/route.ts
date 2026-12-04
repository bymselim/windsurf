import { NextRequest, NextResponse } from "next/server";
import { verifyAdminAuth } from "@/lib/admin-auth-server";
import { applyMuhMirror, readErpData } from "@/lib/erp/store";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!(await verifyAdminAuth(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const data = await readErpData();
  if (request.nextUrl.searchParams.get("mirror") === "1") {
    return NextResponse.json(applyMuhMirror(data));
  }
  return NextResponse.json(data);
}
