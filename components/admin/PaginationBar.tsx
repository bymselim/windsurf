"use client";

type Props = {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
};

export function PaginationBar({ page, pageSize, total, onPageChange }: Props) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const from = total === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const to = Math.min(safePage * pageSize, total);

  if (total <= pageSize) {
    return (
      <p className="text-xs text-zinc-500 mt-3">
        {total} kayıt
      </p>
    );
  }

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm">
      <p className="text-xs text-zinc-500">
        {from}–{to} / {total} kayıt · sayfa {safePage}/{totalPages}
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          className="px-3 py-1.5 rounded-lg border border-zinc-700 text-zinc-300 text-xs disabled:opacity-40"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
        >
          ← Önceki
        </button>
        <button
          type="button"
          className="px-3 py-1.5 rounded-lg border border-zinc-700 text-zinc-300 text-xs disabled:opacity-40"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
        >
          Sonraki →
        </button>
      </div>
    </div>
  );
}

export const LOG_PAGE_SIZE = 50;
