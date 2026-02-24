import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import HistoryList from '../components/HistoryList';
import Pagination from '../components/Pagination';
import { getHistory, deleteHistory } from '../api/client';
import type { AnalysisRecordSummary } from '../types';

export default function HistoryPage() {
  const navigate = useNavigate();

  const [records, setRecords] = useState<AnalysisRecordSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [isLoading, setIsLoading] = useState(false);

  const fetchHistory = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await getHistory(page, pageSize);
      setRecords(data.records);
      setTotal(data.total);
    } catch {
      // 静默处理
    } finally {
      setIsLoading(false);
    }
  }, [page, pageSize]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const handleSelect = (id: number) => {
    navigate(`/history/${id}`);
  };

  const handleDelete = async (id: number) => {
    try {
      await deleteHistory(id);
      await fetchHistory();
    } catch {
      // 静默处理
    }
  };

  return (
    <div className="px-6 py-10 lg:px-12">
      <div className="w-full space-y-6">
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-bold bg-gradient-to-r from-violet-600 to-fuchsia-600 bg-clip-text text-transparent">
            分析历史
          </h1>
          <p className="text-sm text-gray-400">查看过去的分析记录 📋</p>
        </div>

        <div className="glass-card rounded-2xl overflow-hidden">
          {isLoading ? (
            <div className="flex items-center justify-center py-20">
              <span className="text-gray-400 text-sm">加载中…</span>
            </div>
          ) : (
            <HistoryList
              records={records}
              onSelect={handleSelect}
              onDelete={handleDelete}
            />
          )}
        </div>

        {total > pageSize && (
          <Pagination
            page={page}
            total={total}
            pageSize={pageSize}
            onChange={setPage}
          />
        )}
      </div>
    </div>
  );
}
