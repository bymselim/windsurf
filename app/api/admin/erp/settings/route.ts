import { NextRequest, NextResponse } from "next/server";
import { verifyAdminAuth } from "@/lib/admin-auth-server";
import { readErpData, saveErpSettings } from "@/lib/erp/store";

export const dynamic = "force-dynamic";

export async function PUT(request: NextRequest) {
  if (!(await verifyAdminAuth(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const current = (await readErpData()).settings;
  const orderCats = Array.isArray(body?.orderCats)
    ? body.orderCats.map(String).filter(Boolean)
    : current.orderCats;
  const expCats = Array.isArray(body?.expCats)
    ? body.expCats.map(String).filter(Boolean)
    : current.expCats;
  const expSubCats =
    body?.expSubCats && typeof body.expSubCats === "object" && !Array.isArray(body.expSubCats)
      ? Object.fromEntries(
          Object.entries(body.expSubCats as Record<string, unknown>).map(([k, v]) => [
            String(k),
            Array.isArray(v) ? v.map(String).filter(Boolean) : [],
          ])
        )
      : current.expSubCats ?? {};

  const rawAlloc =
    body?.salaryAllocation && typeof body.salaryAllocation === "object"
      ? (body.salaryAllocation as Record<string, unknown>)
      : null;
  const toNames = (v: unknown, fallback: string[]) =>
    Array.isArray(v) ? v.map(String).map((x) => x.trim()).filter(Boolean) : fallback;
  const salaryAllocation = rawAlloc
    ? {
        productionNames: toNames(
          rawAlloc.productionNames,
          current.salaryAllocation?.productionNames ?? []
        ),
        managementNames: toNames(
          rawAlloc.managementNames,
          current.salaryAllocation?.managementNames ?? []
        ),
      }
    : current.salaryAllocation;

  const settings = await saveErpSettings({
    orderCats,
    expCats,
    expSubCats,
    salaryAllocation,
    muhMultiplier:
      body?.muhMultiplier !== undefined ? body.muhMultiplier : current.muhMultiplier,
  });
  return NextResponse.json({ settings });
}
