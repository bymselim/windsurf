import type { Metadata } from "next";
import { BrandAbout } from "@/components/brand/BrandAbout";

export const metadata: Metadata = {
  title: "Ben Kimim? | Melike SEVİNÇ",
  description: "Sanatçı Melike Sevinç hakkında.",
};

export default function BenKimimPage() {
  return <BrandAbout />;
}
