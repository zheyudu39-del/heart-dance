import { useState, useRef, useEffect } from 'react';
import ContactSelector from '../components/ContactSelector';
import { startSimulation, sendSimulatorMessage } from '../api/client';
import type { ApiError } from '../types';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  hint?: string;
}

export default function SimulatorPage() {
  const [view, setView] = useState<'input' | 'chat'>('input');
  const [scenario, setScenario] = useState('');
  const [contactId, setContactId] = useState<number | undefined>(undefined);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const handleStart = async () => {
    const trimmed = scenario.trim();
    if (!trimmed) { setError('请输入场景描述'); return; }
    if (trimmed.length > 500) { setError('场景描述不能超过500个字符'); return; }

    setIsLoading(true);
    setError(null);
    try {
      const res = await startSimulation(trimmed, contactId);
      setSessionId(res.sessionId);
      setMessages([{ role: 'assistant', content: res.reply, hint: res.hint }]);
      setView('chat');
    } catch (err) {
      const apiErr = err as ApiError;
      setError(apiErr?.error?.message || '创建模拟会话失败');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSend = async () => {
    const trimmed = input.trim();
    if (!trimmed || !sessionId) return;

    setMessages((prev) => [...prev, { role: 'user', content: trimmed }]);
    setInput('');
    setIsLoading(true);
    setError(null);

    try {
      const res = await sendSimulatorMessage(sessionId, trimmed);
      setMessages((prev) => [...prev, { role: 'assistant', content: res.reply, hint: res.hint }]);
    } catch (err) {
      const apiErr = err as ApiError;
      setError(apiErr?.error?.message || '发送消息失败');
    } finally {
      setIsLoading(false);
    }
  };

  const handleEnd = () => {
    setView('input');
    setSessionId(null);
    setMessages([]);
    setError(null);
  };

  const handleRestart = async () => {
    if (!scenario.trim()) return;
    setMessages([]);
    setIsLoading(true);
    setError(null);
    try {
      const res = await startSimulation(scenario.trim(), contactId);
      setSessionId(res.sessionId);
      setMessages([{ role: 'assistant', content: res.reply, hint: res.hint }]);
    } catch (err) {
      const apiErr = err as ApiError;
      setError(apiErr?.error?.message || '重新开始失败');
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && !isLoading) {
      e.preventDefault();
      handleSend();
    }
  };

  // 场景输入视图
  if (view === 'input') {
    return (
      <div className="px-6 py-10 lg:px-12">
        <div className="w-full space-y-8">
          <div className="text-center space-y-2">
            <h1 className="text-3xl font-bold bg-gradient-to-r from-violet-600 to-fuchsia-600 bg-clip-text text-transparent">
              🎭 聊天模拟器
            </h1>
            <p className="text-sm text-gray-400">输入场景描述，AI 模拟对方回复，提前练习聊天 💬</p>
          </div>

          <div className="glass-card p-6 space-y-4">
            <div>
              <label className="block text-xs text-gray-400 mb-1.5">场景描述</label>
              <textarea
                value={scenario}
                onChange={(e) => { setScenario(e.target.value); setError(null); }}
                placeholder="例如：第一次约她吃饭后，回到家想继续聊天..."
                rows={4}
                maxLength={500}
                className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-gray-800 text-sm placeholder-gray-400 focus:outline-none focus:border-violet-500 transition-colors resize-none"
              />
              <div className="flex justify-between mt-1">
                <span className={`text-xs ${scenario.length > 500 ? 'text-red-400' : 'text-gray-500'}`}>
                  {scenario.length}/500
                </span>
              </div>
            </div>

            <ContactSelector value={contactId} onChange={setContactId} />

            {error && (
              <div className="flex items-center gap-2 rounded-xl bg-red-50/80 border border-red-200 px-4 py-3 text-sm text-red-600">
                <span>😥</span> {error}
              </div>
            )}

            <button
              onClick={handleStart}
              disabled={isLoading || !scenario.trim()}
              className="w-full py-3 rounded-xl font-medium text-white bg-gradient-to-r from-violet-500 to-fuchsia-500 hover:from-violet-600 hover:to-fuchsia-600 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg"
            >
              {isLoading ? '正在生成...' : '🚀 开始模拟'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 对话练习视图
  return (
    <div className="px-6 py-6 lg:px-12">
      <div className="w-full flex flex-col" style={{ height: 'calc(100vh - 120px)' }}>
        {/* 顶部操作栏 */}
        <div className="glass-card p-3 mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-lg">🎭</span>
            <span className="text-sm text-gray-500 truncate max-w-[200px]">{scenario}</span>
          </div>
          <div className="flex gap-2">
            <button
              onClick={handleRestart}
              disabled={isLoading}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-violet-300 bg-violet-500/10 hover:bg-violet-500/20 transition-colors disabled:opacity-50"
            >
              🔄 重新开始
            </button>
            <button
              onClick={handleEnd}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-gray-400 bg-white/5 hover:bg-white/10 transition-colors"
            >
              ✕ 结束
            </button>
          </div>
        </div>

        {/* 聊天消息区 */}
        <div className="flex-1 overflow-y-auto space-y-3 mb-4 pr-1">
          {messages.map((msg, i) => (
            <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[80%] space-y-1`}>
                <div
                  className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white rounded-br-md'
                      : 'bg-white/10 text-gray-800 rounded-bl-md'
                  }`}
                >
                  {msg.content}
                </div>
                {msg.hint && (
                  <p className="text-xs text-gray-400 px-2">💡 {msg.hint}</p>
                )}
              </div>
            </div>
          ))}

          {isLoading && (
            <div className="flex justify-start">
              <div className="bg-white/10 px-4 py-2.5 rounded-2xl rounded-bl-md text-sm text-gray-400 animate-pulse">
                对方正在输入...
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 rounded-xl bg-red-50/80 border border-red-200 px-4 py-3 text-sm text-red-600">
              <span>😥</span> {error}
            </div>
          )}

          <div ref={chatEndRef} />
        </div>

        {/* 输入区 */}
        <div className="glass-card p-3 flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="输入你的回复..."
            disabled={isLoading}
            className="flex-1 px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-gray-800 text-sm placeholder-gray-400 focus:outline-none focus:border-violet-500 transition-colors disabled:opacity-50"
          />
          <button
            onClick={handleSend}
            disabled={isLoading || !input.trim()}
            className="px-5 py-2.5 rounded-xl font-medium text-white bg-gradient-to-r from-violet-500 to-fuchsia-500 hover:from-violet-600 hover:to-fuchsia-600 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            发送
          </button>
        </div>
      </div>
    </div>
  );
}
