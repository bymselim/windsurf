import Link from "next/link";
import { APP_NAME, APP_VERSION } from "@/lib/app-version";

/** Tüm /admin sayfalarında üstte sistem sürümü. */
export function AdminVersionBar() {
  return (
    <div className="sticky top-0 z-[60] border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2 md:px-8">
        <Link
          href="/admin"
          className="text-xs font-medium text-zinc-300 hover:text-zinc-100 transition"
        >
          Admin
        </Link>
        <p className="text-[11px] font-mono text-zinc-500">
          {APP_NAME} · <span className="text-amber-400/90">v{APP_VERSION}</span>
        </p>
      </div>
    </div>
  );
}
