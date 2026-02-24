import { useState, useEffect, useRef, useCallback } from 'react';
import type { AnalysisReport } from '../types';
import ResultDisplay from './ResultDisplay';
import CoachPanel from './CoachPanel';
import { startMonitor, stopMonitor, getMonitorStatus } from '../api/client';

interface WsMessage {
  type: string;
  target?: string;
  report?: AnalysisReport;
  enabled?: boolean;
  id?: number;
  text?: string;
  message?: string;
}

type MonitorMode = 'auto' | 'clipboard';

export default function WeChatMonitor() {
  const [connected, setConnected] = useState(false);
  const [target, setTarget] = useState<string | null>(null);
  const [report, setReport] = useState<AnalysisReport | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [ws, setWs] = useState<WebSocket | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout>>();

  const [monitorRunning, setMonitorRunning] = useState(false);
  const [inputTarget, setInputTarget] = useState('');
  const [starting, setStarting] = useState(false);
  const [monitorError, setMonitorError] = useState<string | null>(null);
  const [monitorMode, setMonitorMode] = useState<MonitorMode>('auto');
  const [clipboardEnabled, setClipboardEnabled] = useState(false);
  const [autoStatus, setAutoStatus] = useState<'idle' | 'running' | 'failed'>('idle');

  const connect = useCallback(() => {
    const wsUrl = 'ws://localhost:3000/ws/clipboard';
    const wsInstance = new WebSocket(wsUrl);

    wsInstance.onopen = () => {
      setConnected(true);
      setWs(wsInstance);
    };

    wsInstance.onmessage = (event) => {
      const msg: WsMessage = JSON.parse(event.data);
      if (msg.type === 'wechat_result' && msg.report) {
        setTarget(msg.target ?? null);
        setReport(msg.report);
        setAnalyzing(false);
      }
      if (msg.type === 'result' && msg.report) {
        setReport(msg.report);
        setAnalyzing(false);
      }
      if (msg.type === 'detecting') {
        setAnalyzing(true);
      }
      if (msg.type === 'error') {
        setAnalyzing(false);
      }
      if (msg.type === 'status' && msg.enabled !== undefined) {
        setClipboardEnabled(msg.enabled);
      }
    };

    wsInstance.onclose = () => {
      setConnected(false);
      setWs(null);
      reconnectTimer.current = setTimeout(connect, 3000);
    };
    wsInstance.onerror = () => wsInstance.close();
    wsRef.current = wsInstance;
  }, []);

  useEffect(() => {
    connect();
    getMonitorStatus().then(({ monitors }) => {
      const wechat = monitors.find((m) => m.type === 'wechat');
      if (wechat) {
        setMonitorRunning(true);
        setTarget(wechat.target);
        setInputTarget(wechat.target);
        setAutoStatus('running');
        setMonitorMode(wechat.mode === 'clipboard' ? 'clipboard' : 'auto');
      }
    }).catch(() => {});
    return () => {
      clearTimeout(reconnectTimer.current);
      wsRef.current?.close();
    };
  }, [connect]);

  const enableClipboard = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN && !clipboardEnabled) {
      wsRef.current.send(JSON.stringify({ type: 'toggle' }));
    }
  }, [clipboardEnabled]);

  const handleStart = async () => {
    const trimmed = inputTarget.trim();
    if (!trimmed) { setMonitorError('请输入联系人昵称'); return; }
    setStarting(true);
    setMonitorError(null);
    setAutoStatus('idle');

    if (monitorMode === 'auto') {
      // wxauto 自动监听模式
      try {
        const res = await startMonitor(trimmed, 'wechat', undefined, 'wxauto');
        setMonitorRunning(true);
        setTarget(res.target);
        setAutoStatus('running');
      } catch {
        setMonitorError('自动监听启动失败，请确保微信 3.9.x 已登录且窗口未最小化');
        setAutoStatus('failed');
      }
    } else {
      // 剪贴板模式
      enableClipboard();
      setMonitorRunning(true);
      setTarget(trimmed);
    }

    setStarting(false);
  };

  const handleStop = async () => {
    try { await stopMonitor(target || undefined, 'wechat'); } catch { /* silent */ }
    if (wsRef.current?.readyState === WebSocket.OPEN && clipboardEnabled) {
      wsRef.current.send(JSON.stringify({ type: 'toggle' }));
    }
    setMonitorRunning(false);
    setTarget(null);
    setReport(null);
    setAutoStatus('idle');
  };

  return (
    <div className="space-y-4">
      <div className="glass-card p-5 space-y-4">
        <div className="flex items-center gap-3">
          <span className="text-2xl">💬</span>
          <div>
            <h3 className="font-semibold text-gray-800">微信实时监听</h3>
            <p className="text-sm text-gray-400">
              {monitorRunning
                ? `正在监听「${target}」的聊天...`
                : '输入联系人昵称，一键启动自动监听'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 text-sm text-gray-500">
          <div className="flex items-center gap-1.5">
            <span className={`w-2.5 h-2.5 rounded-full ${connected ? 'bg-green-400' : 'bg-red-400'} animate-pulse`} />
            {connected ? 'WebSocket 已连接' : 'WebSocket 未连接'}
          </div>
          {monitorRunning && autoStatus === 'running' && (
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-green-400 animate-pulse" />
              wxauto 自动监听中
            </div>
          )}
          {monitorRunning && clipboardEnabled && (
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-green-400 animate-pulse" />
              剪贴板监听中
            </div>
          )}
        </div>

        {!monitorRunning ? (
          <div className="space-y-3 pt-2 border-t border-white/10">
            <div>
              <label className="block text-sm text-gray-400 mb-1">联系人昵称 *</label>
              <input type="text" value={inputTarget}
                onChange={(e) => { setInputTarget(e.target.value); setMonitorError(null); }}
                placeholder="输入微信联系人昵称"
                className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-gray-800 placeholder-gray-400 focus:outline-none focus:border-violet-500 transition-colors" />
            </div>

            <div>
              <label className="block text-sm text-gray-400 mb-2">监听模式</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMonitorMode('auto')}
                  className={`px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    monitorMode === 'auto'
                      ? 'bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white shadow-lg'
                      : 'bg-white/5 border border-white/10 text-gray-600 hover:bg-white/10'
                  }`}
                >
                  🤖 自动监听
                  <span className="block text-xs mt-0.5 opacity-75">wxauto 自动读取消息</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMonitorMode('clipboard')}
                  className={`px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    monitorMode === 'clipboard'
                      ? 'bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white shadow-lg'
                      : 'bg-white/5 border border-white/10 text-gray-600 hover:bg-white/10'
                  }`}
                >
                  📋 剪贴板监听
                  <span className="block text-xs mt-0.5 opacity-75">Ctrl+C复制聊天记录</span>
                </button>
              </div>
            </div>

            {monitorMode === 'auto' && (
              <div className="flex items-start gap-2 rounded-xl bg-blue-50/80 border border-blue-200 px-4 py-3 text-sm text-blue-700">
                <span className="shrink-0">💡</span>
                <div>
                  <p>通过 wxauto 直接读取微信聊天记录，全自动无需手动操作</p>
                  <p className="mt-1 text-blue-600">需要微信 3.9.x 版本已登录，窗口不要最小化到托盘</p>
                </div>
              </div>
            )}

            {monitorError && (
              <div className="flex items-center gap-2 rounded-xl bg-red-50/80 border border-red-200 px-4 py-3 text-sm text-red-600">
                <span>😥</span> {monitorError}
              </div>
            )}
            <button onClick={handleStart} disabled={starting || !inputTarget.trim()}
              className="w-full py-3 rounded-xl font-medium text-white bg-gradient-to-r from-violet-500 to-fuchsia-500 hover:from-violet-600 hover:to-fuchsia-600 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg">
              {starting ? '启动中...' : '🚀 开始监听'}
            </button>
          </div>
        ) : (
          <div className="space-y-3 pt-2 border-t border-white/10">
            {autoStatus === 'running' && (
              <div className="flex items-center gap-2 rounded-xl bg-green-50/80 border border-green-200 px-4 py-3 text-sm text-green-700">
                <span>✅</span> wxauto 自动监听运行中 — 新消息会自动捕获并分析好感度
              </div>
            )}
            {autoStatus === 'failed' && (
              <div className="flex items-start gap-2 rounded-xl bg-amber-50/80 border border-amber-200 px-4 py-3 text-sm text-amber-700">
                <span className="shrink-0">⚠️</span>
                <div>
                  <p>自动监听启动失败</p>
                  <p className="mt-1 text-amber-600">请确保微信 3.9.x 已登录且窗口可见，或切换到剪贴板模式</p>
                </div>
              </div>
            )}
            {monitorMode === 'clipboard' && (
              <div className="text-sm text-gray-500 space-y-1 px-1">
                <p>📋 在微信中选中聊天记录 → <kbd className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-700 text-xs font-mono">Ctrl+C</kbd> 复制 → 自动分析</p>
              </div>
            )}
            <button onClick={handleStop}
              className="w-full py-3 rounded-xl font-medium text-white bg-gradient-to-r from-red-500 to-orange-500 hover:from-red-600 hover:to-orange-600 transition-all shadow-lg">
              ⏹ 停止监听
            </button>
          </div>
        )}
      </div>

      {analyzing && (
        <div className="glass-card p-4 flex items-center gap-3 animate-pulse">
          <div className="w-5 h-5 border-2 border-violet-400 border-t-transparent rounded-full animate-spin" />
          <p className="text-gray-700">正在分析聊天记录...</p>
        </div>
      )}

      {target && monitorRunning && (
        <div className="glass-card p-3 flex items-center gap-2">
          <span className="text-lg">🎯</span>
          <span className="text-gray-600">监听对象: <span className="text-gray-800 font-medium">{target}</span></span>
        </div>
      )}

      {report && <ResultDisplay report={report} />}
      <CoachPanel ws={ws} />
    </div>
  );
}
