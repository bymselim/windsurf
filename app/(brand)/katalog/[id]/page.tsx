import type { Metadata } from "next";
import { BrandArtworkDetail } from "@/components/brand/BrandArtworkDetail";

export const metadata: Metadata = {
  title: "Eser | Melike SEVİNÇ",
};

export default function ArtworkPage({ params }: { params: { id: string } }) {
  return <BrandArtworkDetail id={decodeURIComponent(params.id)} />;
}
