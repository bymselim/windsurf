import type { Metadata } from "next";
import { Cormorant_Garamond, Outfit } from "next/font/google";
import { BrandShell } from "@/components/brand/BrandShell";
import "../(brand)/brand.css";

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
  title: "Verify Your Art | Melike SEVİNÇ",
  description:
    "Certificate & serial verification · Sertifika ve seri numarası ile eser doğrulama",
};

export default function VerifyYourArtLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className={`${display.variable} ${sans.variable}`}>
      <BrandShell>
        <div className="mx-auto max-w-3xl px-4 py-6">{children}</div>
      </BrandShell>
    </div>
  );
}
