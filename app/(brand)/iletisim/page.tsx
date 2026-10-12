import type { Metadata } from "next";
import { BrandContact } from "@/components/brand/BrandContact";

export const metadata: Metadata = {
  title: "İletişim | Melike SEVİNÇ",
  description: "Melike Sevinç ile iletişime geçin.",
};

export default function IletisimPage() {
  return <BrandContact />;
}
