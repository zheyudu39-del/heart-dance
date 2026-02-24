import { useState, useEffect, useRef, useCallback } from 'react';
import type { CoachSuggestion } from '../types';

interface CoachPanelProps {
  ws: WebSocket | null;
}

interface CoachMessage {
  type: 'coach_suggestion' | 'coach_error';
  target?: string;
  suggestions?: CoachSuggestion[];
  message?: string;
}

export default function CoachPanel({ ws }: CoachPanelProps) {
  const [suggestions, setSuggestions] = useState<CoachSuggestion[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const hadSuggestions = useRef(false);

  const handleMessage = useCallback((event: MessageEvent) => {
    let msg: CoachMessage;
    try {
      msg = JSON.parse(event.data);
    } catch {
      return;
    }

    if (msg.type === 'coach_suggestion' && msg.suggestions) {
      setSuggestions(msg.suggestions);
      setError(null);
    } else if (msg.type === 'coach_error') {
      setError(msg.message ?? 'AI 教练暂时不可用，请稍后重试');
    }
  }, []);

  useEffect(() => {
    if (!ws) return;
    ws.addEventListener('message', handleMessage);
    return () => {
      ws.removeEventListener('message', handleMessage);
    };
  }, [ws, handleMessage]);

  // Only auto-scroll on first suggestion arrival, not every update
  useEffect(() => {
    if (suggestions.length > 0 && !hadSuggestions.current) {
      hadSuggestions.current = true;
      scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
    if (suggestions.length === 0) {
      hadSuggestions.current = false;
    }
  }, [suggestions]);

  const handleCopy = async (text: string, index: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex(null), 2000);
    } catch {
      // Fallback: silently fail
    }
  };

  return (
    <div className="glass-card p-5 space-y-4">
      <div className="flex items-center gap-3">
        <span className="text-2xl">🎯</span>
        <div>
          <h3 className="font-semibold text-gray-800">AI 聊天教练</h3>
          <p className="text-sm text-gray-400">实时回复建议</p>
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div className="flex items-center gap-3 rounded-xl bg-red-50/80 border border-red-200 px-4 py-3 text-sm text-red-600">
          <span>😥</span> {error}
        </div>
      )}

      {/* Waiting state */}
      {suggestions.length === 0 && !error && (
        <div className="flex items-center gap-3 py-4 text-gray-500 text-sm">
          <div className="w-4 h-4 border-2 border-violet-400/40 border-t-transparent rounded-full animate-spin" />
          <span>等待对方消息中...</span>
        </div>
      )}

      {/* Suggestion cards */}
      {suggestions.length > 0 && (
        <div className="space-y-3">
          {suggestions.map((suggestion, index) => (
            <div
              key={`${suggestion.reply.slice(0, 30)}-${index}`}
              className="rounded-xl bg-gradient-to-r from-violet-50 to-fuchsia-50 border border-violet-200 p-4 space-y-2"
            >
              <p className="text-sm text-gray-800 leading-relaxed">{suggestion.reply}</p>
              <p className="text-xs text-gray-500 leading-relaxed">💡 {suggestion.strategy}</p>
              <button
                onClick={() => handleCopy(suggestion.reply, index)}
                className="mt-1 text-xs px-3 py-1.5 rounded-lg bg-violet-100 hover:bg-violet-200 text-violet-600 transition-colors cursor-pointer"
              >
                {copiedIndex === index ? '✅ 已复制' : '📋 复制'}
              </button>
            </div>
          ))}
        </div>
      )}

      <div ref={scrollRef} />
    </div>
  );
}
