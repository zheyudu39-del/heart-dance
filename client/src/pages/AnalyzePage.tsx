import { useState, useEffect } from 'react';
import ChatInput from '../components/ChatInput';
import ResultDisplay from '../components/ResultDisplay';
import ClipboardMonitor from '../components/ClipboardMonitor';
import WeChatMonitor from '../components/WeChatMonitor';
import QQMonitor from '../components/QQMonitor';
import ContactSelector from '../components/ContactSelector';
import SystemLog from '../components/SystemLog';
import { analyzeChat, getModels } from '../api/client';
import { ERROR_MESSAGES } from '../utils/constants';
import type { ApiError, AnalysisReport } from '../types';

type Mode = 'wechat' | 'qq' | 'clipboard' | 'manual';

interface AIModel {
  id: string;
  name: string;
  isDefault: boolean;
}

export default function AnalyzePage() {
  const [isLoading, setIsLoading] = useState(false);
  const [report, setReport] = useState<AnalysisReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('wechat');
  const [contactId, setContactId] = useState<number | undefined>(undefined);
  const [models, setModels] = useState<AIModel[]>([]);
  const [selectedModel, setSelectedModel] = useState<string | undefined>(undefined);
  const [showManual, setShowManual] = useState(false);

  useEffect(() => {
    getModels()
      .then(({ models: m, defaultModel }) => {
        setModels(m);
        if (defaultModel) setSelectedModel(defaultModel);
      })
      .catch(() => {
        // 获取模型列表失败，使用默认
      });
  }, []);

  const handleSubmit = async (text: string) => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await analyzeChat(text, contactId, selectedModel);
      setReport(response.report);
    } catch (err) {
      const apiError = err as ApiError;
      const errorType = apiError?.error?.type;
      const message =
        (errorType && ERROR_MESSAGES[errorType]) ||
        apiError?.error?.message ||
        '未知错误，请稍后重试';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  const modes: { key: Mode; icon: string; label: string }[] = [
    { key: 'wechat', icon: '💬', label: '微信监听' },
    { key: 'qq', icon: '🐧', label: 'QQ监听' },
    { key: 'clipboard', icon: '📋', label: '剪贴板' },
    { key: 'manual', icon: '📝', label: '手动粘贴' },
  ];

  return (
    <div className="px-6 py-10 lg:px-12">
      <div className="w-full space-y-8">
        {/* 标题区 */}
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-bold bg-gradient-to-r from-violet-600 to-fuchsia-600 bg-clip-text text-transparent">
            聊天情感分析
          </h1>
          <p className="text-sm text-gray-400">AI 心理学专家帮你分析对方的好感度 💕</p>
        </div>

        {/* 模式切换 */}
        <div className="flex justify-center">
          <div className="glass-card inline-flex p-1 gap-1">
            {modes.map((m) => (
              <button
                key={m.key}
                onClick={() => setMode(m.key)}
                className={`px-3 py-2 rounded-xl text-sm font-medium transition-all ${
                  mode === m.key
                    ? 'bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white shadow-lg'
                    : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                {m.icon} {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* AI 模型选择 */}
        {models.length > 1 && (
          <div className="flex justify-center">
            <div className="glass-card inline-flex items-center gap-2 px-4 py-2">
              <span className="text-xs text-gray-400">🤖 AI 模型</span>
              {models.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setSelectedModel(m.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    selectedModel === m.id
                      ? 'bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white shadow-md'
                      : 'text-gray-500 hover:text-gray-800 hover:bg-white/10'
                  }`}
                >
                  {m.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {mode === 'wechat' && (
          <>
            <ContactSelector value={contactId} onChange={setContactId} />
            <WeChatMonitor />
            {/* 手动分析区域 */}
            <div className="glass-card rounded-2xl overflow-hidden">
              <button onClick={() => setShowManual(prev => !prev)}
                className="w-full flex items-center justify-between px-5 py-3 hover:bg-white/5 transition-colors">
                <span className="text-sm text-gray-600">📝 手动粘贴聊天记录分析</span>
                <span className="text-gray-400 text-sm">{showManual ? '▲ 收起' : '▼ 展开'}</span>
              </button>
              {showManual && (
                <div className="px-5 pb-5 border-t border-white/10 pt-4">
                  <ChatInput onSubmit={handleSubmit} isLoading={isLoading} />
                </div>
              )}
            </div>
            {error && (
              <div className="flex items-center gap-3 rounded-2xl bg-red-50/80 backdrop-blur border border-red-200 px-5 py-4 text-sm text-red-600">
                <span>😥</span> {error}
              </div>
            )}
            {report && <ResultDisplay report={report} />}
          </>
        )}
        {mode === 'qq' && (
          <>
            <ContactSelector value={contactId} onChange={setContactId} />
            <QQMonitor />
            <div className="glass-card rounded-2xl overflow-hidden">
              <button onClick={() => setShowManual(prev => !prev)}
                className="w-full flex items-center justify-between px-5 py-3 hover:bg-white/5 transition-colors">
                <span className="text-sm text-gray-600">📝 手动粘贴聊天记录分析</span>
                <span className="text-gray-400 text-sm">{showManual ? '▲ 收起' : '▼ 展开'}</span>
              </button>
              {showManual && (
                <div className="px-5 pb-5 border-t border-white/10 pt-4">
                  <ChatInput onSubmit={handleSubmit} isLoading={isLoading} />
                </div>
              )}
            </div>
            {error && (
              <div className="flex items-center gap-3 rounded-2xl bg-red-50/80 backdrop-blur border border-red-200 px-5 py-4 text-sm text-red-600">
                <span>😥</span> {error}
              </div>
            )}
            {report && <ResultDisplay report={report} />}
          </>
        )}
        {mode === 'clipboard' && (
          <>
            <ContactSelector value={contactId} onChange={setContactId} />
            <ClipboardMonitor />
          </>
        )}
        {mode === 'manual' && (
          <>
            <ContactSelector value={contactId} onChange={setContactId} />
            <ChatInput onSubmit={handleSubmit} isLoading={isLoading} />

            {error && (
              <div className="flex items-center gap-3 rounded-2xl bg-red-50/80 backdrop-blur border border-red-200 px-5 py-4 text-sm text-red-600">
                <span>😥</span> {error}
              </div>
            )}

            {report && <ResultDisplay report={report} />}
          </>
        )}

        {/* 系统日志 */}
        <SystemLog />
      </div>
    </div>
  );
}
