"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { logoutAdminSession, verifyAdminSession } from "@/lib/admin-auth-client";
import { APP_NAME, APP_VERSION } from "@/lib/app-version";

const NAV = [
  { href: "/erp", label: "ERP", desc: "Sipariş, gider ve raporlar — İş Paneli", icon: "⬡" },
  { href: "/c", label: "Hızlı mesajlar", desc: "Kayıtlı cevaplar — kopyala / yapıştır", icon: "⚡" },
  {
    href: "/admin/site",
    label: "Ana Website",
    desc: "Ana sayfa, ben kimim, iletişim, katalog metin/görselleri",
    icon: "◈",
  },
  {
    href: "/admin/tanidikalan",
    label: "Tanıdık Alan",
    desc: "Sergi kataloğu — görseller ve eser bilgileri",
    icon: "◇",
  },
  {
    href: "/admin/new",
    label: "New Katalog",
    desc: "Kategorilerden seçmeli katalog — /new",
    icon: "▣",
  },
  { href: "/admin/artworks", label: "Artworks", desc: "Edit all artworks", icon: "🖼️" },
  { href: "/admin/uploads", label: "Uploads", desc: "Upload photos/videos", icon: "⬆️" },
  { href: "/admin/categories", label: "Categories", desc: "Manage categories", icon: "📁" },
  { href: "/admin/quotes", label: "Quotes", desc: "Welcome text + quotes/links", icon: "💬" },
  {
    href: "/admin/access-logs",
    label: "Logs & Analytics",
    desc: "Access, gate logs, analytics ve depolama",
    icon: "📋",
  },
  { href: "/admin/faq-access", label: "FAQ Access", desc: "FAQ link erişim kayıtları", icon: "📄" },
  { href: "/admin/settings", label: "Settings", desc: "Change passwords", icon: "🔐" },
];

export default function AdminDashboardPage() {
  const router = useRouter();
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const ok = await verifyAdminSession();
      if (!cancelled) setIsAuthenticated(ok);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (isAuthenticated === false) {
      router.replace("/admin/access-logs");
    }
  }, [isAuthenticated, router]);

  if (isAuthenticated === null) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
        <p className="text-zinc-400">Loading...</p>
      </div>
    );
  }

  if (!isAuthenticated) return null;

  const handleLogout = async () => {
    await logoutAdminSession();
    router.replace("/admin/access-logs");
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-white p-4 md:p-8">
      <div className="max-w-2xl mx-auto">
        <div className="flex flex-wrap justify-between items-center gap-4 mb-8">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold mb-2">Admin Dashboard</h1>
            <p className="text-zinc-400">Manage your gallery</p>
          </div>
          <button
            onClick={handleLogout}
            className="px-4 py-2 bg-red-500/20 hover:bg-red-500/30 text-red-400 rounded-lg border border-red-500/30 transition"
          >
            Logout
          </button>
        </div>

        <nav className="space-y-3">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="block p-4 rounded-xl border border-zinc-800 bg-zinc-900/50 hover:bg-zinc-800/50 hover:border-zinc-700 transition"
            >
              <span className="mr-2" aria-hidden>{item.icon}</span>
              <span className="font-semibold text-zinc-100">{item.label}</span>
              <p className="text-sm text-zinc-500 mt-1">{item.desc}</p>
            </Link>
          ))}
        </nav>

        <div className="mt-8 p-4 rounded-xl border border-zinc-800 bg-zinc-900/30">
          <p className="text-sm text-zinc-500">
            Import/Export for bulk operations can be added later.
          </p>
          <p className="mt-3 text-xs text-zinc-600 font-mono">
            {APP_NAME} · v{APP_VERSION}
          </p>
        </div>
      </div>
    </div>
  );
}
