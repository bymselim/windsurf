import type { Metadata } from "next";
import { BrandCatalog } from "@/components/brand/BrandCatalog";

export const metadata: Metadata = {
  title: "Koleksiyonlar | Melike SEVİNÇ",
  description: "Stone, Balloon, Cosmo ve daha fazla koleksiyon.",
};

export default function KatalogPage() {
  return <BrandCatalog />;
}
