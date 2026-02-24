import { useState, useEffect, useRef, useCallback } from 'react';
import type { AnalysisReport } from '../types';
import ResultDisplay from './ResultDisplay';

interface WsMessage {
  type: 'status' | 'detecting' | 'result' | 'error';
  enabled?: boolean;
  text?: string;
  id?: number;
  report?: AnalysisReport;
  message?: string;
}

export default function ClipboardMonitor() {
  const [enabled, setEnabled] = useState(false);
  const [connected, setConnected] = useState(false);
  const [detecting, setDetecting] = useState<string | null>(null);
  const [report, setReport] = useState<AnalysisReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout>>();

  const connect = useCallback(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//localhost:3000/ws/clipboard`;
    const ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      setConnected(true);
      setError(null);
    };

    ws.onmessage = (event) => {
      const msg: WsMessage = JSON.parse(event.data);
      switch (msg.type) {
        case 'status':
          setEnabled(msg.enabled ?? false);
          break;
        case 'detecting':
          setDetecting(msg.text ?? null);
          setError(null);
          break;
        case 'result':
          setDetecting(null);
          if (msg.report) setReport(msg.report);
          break;
        case 'error':
          setDetecting(null);
          setError(msg.message ?? '分析失败');
          break;
      }
    };

    ws.onclose = () => {
      setConnected(false);
      // Auto reconnect after 3s
      reconnectTimer.current = setTimeout(connect, 3000);
    };

    ws.onerror = () => {
      ws.close();
    };

    wsRef.current = ws;
  }, []);

  useEffect(() => {
    connect();
    return () => {
      clearTimeout(reconnectTimer.current);
      wsRef.current?.close();
    };
  }, [connect]);

  const toggle = () => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'toggle' }));
    }
  };

  return (
    <div className="space-y-4">
      {/* 监听开关卡片 */}
      <div className="glass-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-2xl">{enabled ? '👁️' : '😴'}</span>
            <div>
              <h3 className="text-sm font-semibold text-gray-800">剪贴板智能监听</h3>
              <p className="text-xs text-gray-400">
                {connected
                  ? enabled
                    ? '监听中 — 复制聊天记录自动分析'
                    : '已暂停 — 点击开启'
                  : '连接中...'}
              </p>
            </div>
          </div>

          <button
            onClick={toggle}
            disabled={!connected}
            className={`relative w-14 h-7 rounded-full transition-colors duration-300 ${
              enabled
                ? 'bg-gradient-to-r from-violet-500 to-fuchsia-500'
                : 'bg-gray-600'
            } ${!connected ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
            aria-label={enabled ? '关闭剪贴板监听' : '开启剪贴板监听'}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow transition-transform duration-300 ${
                enabled ? 'translate-x-7' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Connection status dot */}
        <div className="flex items-center gap-2 text-xs text-gray-500">
          <span className={`w-2 h-2 rounded-full ${connected ? 'bg-green-400' : 'bg-red-400'} animate-pulse`} />
          {connected ? 'WebSocket 已连接' : 'WebSocket 未连接'}
        </div>
      </div>

      {/* Detecting indicator */}
      {detecting && (
        <div className="glass-card p-4 flex items-center gap-3 animate-pulse">
          <div className="w-5 h-5 border-2 border-violet-400 border-t-transparent rounded-full animate-spin" />
          <div className="flex-1 min-w-0">
            <p className="text-sm text-gray-700 font-medium">正在分析...</p>
            <p className="text-xs text-gray-400 truncate">{detecting}</p>
          </div>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="flex items-center gap-3 rounded-2xl bg-red-50/80 backdrop-blur border border-red-200 px-5 py-4 text-sm text-red-600">
          <span>😥</span> {error}
        </div>
      )}

      {/* Result */}
      {report && <ResultDisplay report={report} />}
    </div>
  );
}
