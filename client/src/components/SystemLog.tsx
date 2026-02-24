import { useState, useEffect, useRef, useCallback } from 'react';

interface LogEntry {
  level: string;
  message: string;
  timestamp: string;
}

export default function SystemLog() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [connected, setConnected] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout>>();

  const connect = useCallback(() => {
    const ws = new WebSocket('ws://localhost:3000/ws/clipboard');
    ws.onopen = () => setConnected(true);
    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'system_log') {
          setLogs(prev => {
            const next = [...prev, { level: msg.level, message: msg.message, timestamp: msg.timestamp }];
            return next.length > 200 ? next.slice(-200) : next;
          });
        }
      } catch { /* ignore */ }
    };
    ws.onclose = () => { setConnected(false); reconnectTimer.current = setTimeout(connect, 3000); };
    ws.onerror = () => ws.close();
    wsRef.current = ws;
  }, []);

  useEffect(() => {
    connect();
    return () => { clearTimeout(reconnectTimer.current); wsRef.current?.close(); };
  }, [connect]);

  useEffect(() => {
    if (expanded) bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs, expanded]);

  const levelStyle = (level: string) => {
    if (level === 'error') return 'text-red-400';
    if (level === 'warn') return 'text-yellow-400';
    return 'text-green-400';
  };

  const levelIcon = (level: string) => {
    if (level === 'error') return '❌';
    if (level === 'warn') return '⚠️';
    return '✅';
  };

  const formatTime = (ts: string) => {
    try { return new Date(ts).toLocaleTimeString('zh-CN', { hour12: false }); }
    catch { return ''; }
  };

  return (
    <div className="glass-card overflow-hidden">
      <button onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between px-5 py-3 hover:bg-white/5 transition-colors">
        <div className="flex items-center gap-2">
          <span className="text-lg">🖥️</span>
          <span className="font-semibold text-gray-800">系统日志</span>
          <span className={`w-2 h-2 rounded-full ${connected ? 'bg-green-400' : 'bg-red-400'} animate-pulse`} />
          <span className="text-xs text-gray-400">({logs.length})</span>
        </div>
        <span className="text-gray-400 text-sm">{expanded ? '▲ 收起' : '▼ 展开'}</span>
      </button>

      {expanded && (
        <div className="border-t border-white/10">
          <div className="flex items-center justify-between px-5 py-2 bg-black/5">
            <span className="text-xs text-gray-400">实时后端日志</span>
            <button onClick={() => setLogs([])}
              className="text-xs text-gray-400 hover:text-red-400 transition-colors">🗑️ 清空</button>
          </div>
          <div className="max-h-[300px] overflow-y-auto px-5 py-2 space-y-0.5 bg-gray-900/5 font-mono text-xs">
            {logs.length === 0 && (
              <p className="text-gray-400 py-4 text-center">暂无日志...</p>
            )}
            {logs.map((log, i) => (
              <div key={i} className="flex gap-2 py-0.5 leading-relaxed">
                <span className="text-gray-400 shrink-0">{formatTime(log.timestamp)}</span>
                <span className="shrink-0">{levelIcon(log.level)}</span>
                <span className={levelStyle(log.level)}>{log.message}</span>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>
        </div>
      )}
    </div>
  );
}
