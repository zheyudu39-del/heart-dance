import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { getContacts, createContact } from '../api/client';
import { LEVEL_COLORS, LEVEL_LABELS } from '../utils/constants';
import type { ContactSummary, ApiError, FavorabilityLevel } from '../types';

/** 根据百分比推断好感等级 */
function inferLevel(percentage: number): FavorabilityLevel {
  if (percentage < 20) return 'VERY_COLD' as FavorabilityLevel;
  if (percentage < 40) return 'NORMAL_FRIEND' as FavorabilityLevel;
  if (percentage < 60) return 'SLIGHT_INTEREST' as FavorabilityLevel;
  if (percentage < 80) return 'OBVIOUS_LIKE' as FavorabilityLevel;
  return 'DEEP_AMBIGUITY' as FavorabilityLevel;
}

export default function ContactListPage() {
  const navigate = useNavigate();

  const [contacts, setContacts] = useState<ContactSummary[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newNote, setNewNote] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchContacts = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await getContacts();
      setContacts(data);
    } catch {
      // 静默处理
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchContacts();
  }, [fetchContacts]);

  const handleCreate = async () => {
    const trimmed = newName.trim();
    if (!trimmed) return;

    setCreating(true);
    setError(null);
    try {
      await createContact(trimmed, newNote.trim() || undefined);
      setShowModal(false);
      setNewName('');
      setNewNote('');
      await fetchContacts();
    } catch (err) {
      const apiError = err as ApiError;
      if (apiError?.error?.type === 'DuplicateName') {
        setError('联系人名称已存在，请使用其他名称');
      } else {
        setError(apiError?.error?.message || '创建失败，请稍后重试');
      }
    } finally {
      setCreating(false);
    }
  };

  const closeModal = () => {
    setShowModal(false);
    setNewName('');
    setNewNote('');
    setError(null);
  };

  return (
    <div className="px-6 py-10 lg:px-12">
      <div className="w-full space-y-6">
        {/* 标题区 */}
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <h1 className="text-3xl font-bold bg-gradient-to-r from-violet-600 to-fuchsia-600 bg-clip-text text-transparent">
              联系人
            </h1>
            <p className="text-sm text-gray-400">管理你的聊天对象 👥</p>
          </div>
          <button
            onClick={() => setShowModal(true)}
            className="px-4 py-2 rounded-xl text-sm font-medium bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white shadow-lg hover:shadow-xl transition-all"
          >
            + 新建联系人
          </button>
        </div>

        {/* 联系人列表 */}
        {isLoading ? (
          <div className="glass-card rounded-2xl flex items-center justify-center py-20">
            <span className="text-gray-400 text-sm">加载中…</span>
          </div>
        ) : contacts.length === 0 ? (
          <div className="glass-card rounded-2xl flex flex-col items-center justify-center py-20 space-y-3">
            <span className="text-4xl">📭</span>
            <p className="text-gray-400 text-sm">还没有联系人，点击上方按钮创建</p>
          </div>
        ) : (
          <div className="space-y-3">
            {contacts.map((contact) => {
              const hasData = contact.latestPercentage !== null;
              const level = hasData ? inferLevel(contact.latestPercentage!) : null;
              const colors = level ? LEVEL_COLORS[level] : null;
              const label = level ? LEVEL_LABELS[level] : null;

              return (
                <button
                  key={contact.id}
                  onClick={() => navigate(`/contacts/${contact.id}`)}
                  className="glass-card rounded-2xl w-full text-left px-5 py-4 hover:bg-white/10 transition-all cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-gray-800 truncate">
                          {contact.name}
                        </span>
                        {contact.note && (
                          <span className="text-xs text-gray-500 truncate">
                            {contact.note}
                          </span>
                        )}
                      </div>
                      {contact.latestAnalysisAt && (
                        <p className="text-xs text-gray-500">
                          最近分析: {new Date(contact.latestAnalysisAt).toLocaleString('zh-CN')}
                        </p>
                      )}
                    </div>

                    {hasData && colors && label ? (
                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`text-sm font-bold bg-gradient-to-r ${colors.gradient} bg-clip-text text-transparent`}>
                          {contact.latestPercentage}%
                        </span>
                        <span className={`text-xs px-2 py-0.5 rounded-full ${colors.bg} ${colors.text}`}>
                          {label}
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs text-gray-500 shrink-0">暂无分析</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 新建联系人弹窗 */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="glass-card rounded-2xl w-full max-w-sm mx-4 p-6 space-y-4">
            <h2 className="text-lg font-bold bg-gradient-to-r from-violet-600 to-fuchsia-600 bg-clip-text text-transparent">
              新建联系人
            </h2>

            <div className="space-y-3">
              <div>
                <label className="block text-sm text-gray-400 mb-1">
                  名称 <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="输入联系人名称"
                  className="w-full px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-gray-800 placeholder-gray-400 focus:outline-none focus:border-violet-500 transition-colors"
                  autoFocus
                />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">备注</label>
                <input
                  type="text"
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  placeholder="选填备注信息"
                  className="w-full px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-gray-800 placeholder-gray-400 focus:outline-none focus:border-violet-500 transition-colors"
                />
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-xl bg-red-50/80 backdrop-blur border border-red-200 px-4 py-2.5 text-sm text-red-600">
                <span>😥</span> {error}
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <button
                onClick={closeModal}
                className="flex-1 px-4 py-2 rounded-xl text-sm font-medium text-gray-500 hover:text-gray-800 border border-white/10 hover:border-gray-300 transition-all"
              >
                取消
              </button>
              <button
                onClick={handleCreate}
                disabled={!newName.trim() || creating}
                className="flex-1 px-4 py-2 rounded-xl text-sm font-medium bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white shadow-lg hover:shadow-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {creating ? '创建中…' : '创建'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
