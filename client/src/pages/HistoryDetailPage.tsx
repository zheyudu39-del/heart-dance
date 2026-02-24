import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import ResultDisplay from '../components/ResultDisplay';
import { getHistoryDetail } from '../api/client';
import type { AnalysisRecordDetail } from '../types';

export default function HistoryDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [record, setRecord] = useState<AnalysisRecordDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;

    const fetchDetail = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const data = await getHistoryDetail(Number(id));
        setRecord(data);
      } catch {
        setError('无法加载该记录，可能已被删除');
      } finally {
        setIsLoading(false);
      }
    };

    fetchDetail();
  }, [id]);

  return (
    <div className="px-6 py-10 lg:px-12">
      <div className="w-full space-y-6">
        <button
          onClick={() => navigate('/history')}
          className="inline-flex items-center gap-1.5 text-sm text-gray-400 hover:text-violet-600 transition-colors"
        >
          ← 返回历史记录
        </button>

        {isLoading && (
          <div className="flex items-center justify-center py-20">
            <span className="text-gray-400 text-sm">加载中…</span>
          </div>
        )}

        {error && (
          <div className="flex items-center gap-3 rounded-2xl bg-red-50/80 backdrop-blur border border-red-200 px-5 py-4 text-sm text-red-600">
            <span>😥</span> {error}
          </div>
        )}

        {record && (
          <>
            <p className="text-xs text-gray-400 text-center">
              分析时间：{new Date(record.createdAt).toLocaleString('zh-CN')}
            </p>

            <ResultDisplay report={record.report} />

            <div className="glass-card rounded-2xl p-6">
              <h3 className="text-sm font-semibold text-gray-800 mb-3 flex items-center gap-2">
                <span>📝</span> 原始聊天记录
              </h3>
              <pre className="whitespace-pre-wrap rounded-xl bg-gray-50/80 p-4 text-sm text-gray-600 leading-relaxed">
                {record.chatText}
              </pre>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
