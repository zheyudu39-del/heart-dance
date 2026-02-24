interface PaginationProps {
  page: number;
  total: number;
  pageSize: number;
  onChange: (page: number) => void;
}

export default function Pagination({ page, total, pageSize, onChange }: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const isFirstPage = page <= 1;
  const isLastPage = page >= totalPages;

  return (
    <div className="flex items-center justify-center gap-3 py-4">
      <button
        onClick={() => onChange(page - 1)}
        disabled={isFirstPage}
        className="px-4 py-2 rounded-xl glass-card text-sm font-medium text-gray-600 hover:bg-white/80 disabled:text-gray-300 disabled:cursor-not-allowed transition-all"
      >
        ← 上一页
      </button>
      <span className="text-xs text-gray-400 px-2">
        {page} / {totalPages}
      </span>
      <button
        onClick={() => onChange(page + 1)}
        disabled={isLastPage}
        className="px-4 py-2 rounded-xl glass-card text-sm font-medium text-gray-600 hover:bg-white/80 disabled:text-gray-300 disabled:cursor-not-allowed transition-all"
      >
        下一页 →
      </button>
    </div>
  );
}
