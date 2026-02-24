import type { AnalysisRecordSummary } from '../types';
import { LEVEL_COLORS, LEVEL_LABELS } from '../utils/constants';

interface HistoryListProps {
  records: AnalysisRecordSummary[];
  onSelect: (id: number) => void;
  onDelete: (id: number) => void;
}

export default function HistoryList({ records, onSelect, onDelete }: HistoryListProps) {
  if (records.length === 0) {
    return (
      <div className="text-center py-20 space-y-3">
        <p className="text-4xl">📭</p>
        <p className="text-gray-400 text-sm">暂无分析记录</p>
        <p className="text-gray-400/70 text-xs">前往分析页面，开始你的第一次分析吧</p>
      </div>
    );
  }

  const handleDelete = (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    if (window.confirm('确定要删除这条分析记录吗？')) {
      onDelete(id);
    }
  };

  return (
    <div className="divide-y divide-gray-100/50">
      {records.map((record) => {
        const colors = LEVEL_COLORS[record.level];
        const label = LEVEL_LABELS[record.level];

        return (
          <div
            key={record.id}
            onClick={() => onSelect(record.id)}
            className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-white/50 cursor-pointer transition-all group"
          >
            <div className="flex items-center gap-4 min-w-0">
              <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${colors.gradient} flex items-center justify-center text-white font-bold text-sm shadow-sm`}>
                {record.favorabilityPercentage}%
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm">{colors.emoji}</span>
                  <span className={`text-sm font-medium ${colors.text}`}>{label}</span>
                </div>
                <time className="text-xs text-gray-400 mt-0.5 block">
                  {new Date(record.createdAt).toLocaleString('zh-CN')}
                </time>
              </div>
            </div>
            <button
              onClick={(e) => handleDelete(e, record.id)}
              className="shrink-0 opacity-0 group-hover:opacity-100 px-3 py-1.5 rounded-lg text-xs text-red-500 hover:bg-red-50 transition-all"
            >
              删除
            </button>
          </div>
        );
      })}
    </div>
  );
}
