"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ADMIN_LOGIN_PATH, verifyAdminSession } from "@/lib/admin-auth-client";

const ARCHIVE_NAV = [
  {
    href: "/admin/artworks",
    label: "Artworks",
    desc: "Edit all artworks (eski galeri CMS)",
    icon: "🖼️",
  },
  {
    href: "/admin/uploads",
    label: "Uploads",
    desc: "Upload photos/videos",
    icon: "⬆️",
  },
  {
    href: "/admin/categories",
    label: "Categories",
    desc: "Manage categories",
    icon: "📁",
  },
  {
    href: "/admin/quotes",
    label: "Quotes",
    desc: "Welcome text + quotes/links",
    icon: "💬",
  },
  {
    href: "/admin/tanidikalan",
    label: "Tanıdık Alan",
    desc: "Sergi kataloğu — görseller ve eser bilgileri",
    icon: "◇",
  },
  {
    href: "/admin/faq-access",
    label: "FAQ Access",
    desc: "FAQ link erişim kayıtları",
    icon: "📄",
  },
];

export default function AdminArchivePage() {
  const router = useRouter();
  const [auth, setAuth] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const ok = await verifyAdminSession();
      if (!cancelled) setAuth(ok);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (auth === false) router.replace(ADMIN_LOGIN_PATH);
  }, [auth, router]);

  if (auth === null) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
        <p className="text-zinc-400">Loading...</p>
      </div>
    );
  }

  if (!auth) return null;

  return (
    <div className="min-h-screen bg-zinc-950 text-white p-4 md:p-8">
      <div className="max-w-2xl mx-auto">
        <div className="mb-8 flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wider text-zinc-500 mb-1">
              Arşiv
            </p>
            <h1 className="text-2xl md:text-3xl font-bold mb-2">Eski / yardımcı araçlar</h1>
            <p className="text-zinc-400 text-sm">
              Asıl katalog artık{" "}
              <Link href="/admin/new" className="text-amber-400 hover:underline">
                New Katalog
              </Link>
              . Bu sayfalar arşivde tutuluyor.
            </p>
          </div>
          <Link
            href="/admin"
            className="px-3 py-2 rounded-lg border border-zinc-700 text-sm text-zinc-300 hover:bg-zinc-900"
          >
              ← Admin
          </Link>
        </div>

        <nav className="space-y-3">
          {ARCHIVE_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="block p-4 rounded-xl border border-zinc-800 bg-zinc-900/50 hover:bg-zinc-800/50 hover:border-zinc-700 transition"
            >
              <span className="mr-2" aria-hidden>
                {item.icon}
              </span>
              <span className="font-semibold text-zinc-100">{item.label}</span>
              <p className="text-sm text-zinc-500 mt-1">{item.desc}</p>
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
