import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getContactDetail, deleteContact } from '../api/client';
import TrendChart from '../components/TrendChart';
import { LEVEL_COLORS, LEVEL_LABELS } from '../utils/constants';
import type { ContactDetail, FavorabilityLevel } from '../types';

export default function ContactDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [contact, setContact] = useState<ContactDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!id) return;

    const fetchDetail = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const data = await getContactDetail(Number(id));
        setContact(data);
      } catch {
        setError('无法加载联系人详情，可能已被删除');
      } finally {
        setIsLoading(false);
      }
    };

    fetchDetail();
  }, [id]);

  const handleDelete = async () => {
    if (!id) return;
    setDeleting(true);
    try {
      await deleteContact(Number(id));
      navigate('/contacts');
    } catch {
      setError('删除失败，请稍后重试');
      setShowConfirm(false);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="px-6 py-10 lg:px-12">
      <div className="w-full space-y-6">
        {/* 返回按钮 */}
        <button
          onClick={() => navigate('/contacts')}
          className="inline-flex items-center gap-1.5 text-sm text-gray-400 hover:text-violet-600 transition-colors"
        >
          ← 返回联系人列表
        </button>

        {/* 加载状态 */}
        {isLoading && (
          <div className="flex items-center justify-center py-20">
            <span className="text-gray-400 text-sm">加载中…</span>
          </div>
        )}

        {/* 错误状态 */}
        {error && (
          <div className="flex items-center gap-3 rounded-2xl bg-red-50/80 backdrop-blur border border-red-200 px-5 py-4 text-sm text-red-600">
            <span>😥</span> {error}
          </div>
        )}

        {contact && (
          <>
            {/* 联系人信息头部 */}
            <div className="glass-card rounded-2xl p-6">
              <div className="flex items-center justify-between">
                <div className="space-y-1 min-w-0">
                  <h1 className="text-2xl font-bold bg-gradient-to-r from-violet-600 to-fuchsia-600 bg-clip-text text-transparent truncate">
                    {contact.name}
                  </h1>
                  {contact.note && (
                    <p className="text-sm text-gray-400">{contact.note}</p>
                  )}
                  <p className="text-xs text-gray-500">
                    创建于 {new Date(contact.createdAt).toLocaleString('zh-CN')}
                  </p>
                </div>
                <button
                  onClick={() => setShowConfirm(true)}
                  className="shrink-0 px-3 py-1.5 rounded-xl text-xs font-medium text-red-400 border border-red-400/30 hover:bg-red-500/10 transition-all"
                >
                  删除联系人
                </button>
              </div>
            </div>

            {/* 趋势图 */}
            <TrendChart data={contact.records} />

            {/* 历史分析记录列表 */}
            <div className="glass-card rounded-2xl p-6">
              <h3 className="text-sm font-semibold text-gray-800 mb-4 flex items-center gap-2">
                <span>📋</span> 历史分析记录
              </h3>
              {contact.records.length === 0 ? (
                <p className="text-gray-400 text-sm text-center py-4">
                  暂无分析记录
                </p>
              ) : (
                <div className="space-y-2">
                  {[...contact.records]
                    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                    .map((record) => {
                      const level = record.level as FavorabilityLevel;
                      const colors = LEVEL_COLORS[level];
                      const label = LEVEL_LABELS[level];

                      return (
                        <button
                          key={record.id}
                          onClick={() => navigate(`/history/${record.id}`)}
                          className="w-full text-left px-4 py-3 rounded-xl bg-white/5 border border-white/10 hover:border-violet-500/30 hover:bg-white/10 transition-all cursor-pointer"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs text-gray-500">
                              {new Date(record.createdAt).toLocaleString('zh-CN')}
                            </span>
                            <div className="flex items-center gap-2">
                              {colors && (
                                <span className={`text-sm font-bold bg-gradient-to-r ${colors.gradient} bg-clip-text text-transparent`}>
                                  {record.favorabilityPercentage}%
                                </span>
                              )}
                              {colors && label && (
                                <span className={`text-xs px-2 py-0.5 rounded-full ${colors.bg} ${colors.text}`}>
                                  {label}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* 删除确认弹窗 */}
      {showConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="glass-card rounded-2xl w-full max-w-sm mx-4 p-6 space-y-4">
            <h2 className="text-lg font-bold text-gray-800">确认删除</h2>
            <p className="text-sm text-gray-500">
              删除联系人「{contact?.name}」后，其关联的分析记录将变为未分类。此操作不可撤销。
            </p>
            <div className="flex gap-3 pt-2">
              <button
                onClick={() => setShowConfirm(false)}
                className="flex-1 px-4 py-2 rounded-xl text-sm font-medium text-gray-500 hover:text-gray-800 border border-white/10 hover:border-gray-300 transition-all"
              >
                取消
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="flex-1 px-4 py-2 rounded-xl text-sm font-medium bg-red-500 text-white shadow-lg hover:bg-red-600 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {deleting ? '删除中…' : '确认删除'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
