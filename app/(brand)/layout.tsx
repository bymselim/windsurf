import type { Metadata } from "next";
import { Cormorant_Garamond, Outfit } from "next/font/google";
import { BrandShell } from "@/components/brand/BrandShell";
import "./brand.css";

const display = Cormorant_Garamond({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-brand-display",
  display: "swap",
});

const sans = Outfit({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-brand-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Melike SEVİNÇ | Contemporary Art",
  description:
    "Çağdaş heykel ve sanat — Melike Sevinç. Koleksiyonlar, özel projeler ve eser doğrulama.",
};

export default function BrandLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${display.variable} ${sans.variable}`}>
      <BrandShell>{children}</BrandShell>
    </div>
  );
}
