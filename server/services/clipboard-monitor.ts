import clipboardy from 'clipboardy';
import { WebSocketServer, WebSocket } from 'ws';
import type { Server } from 'http';
import { AnalyzeService } from './analyze-service.js';
import type { CoachEngine } from './coach-engine.js';
import type { ContactService } from './contact-service.js';

export class ClipboardMonitor {
  private wss: WebSocketServer | null = null;
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private lastClipboard = '';
  private analyzeService: AnalyzeService;
  private isAnalyzing = false;
  private enabled = false;
  private coachEngine: CoachEngine | null;
  private contactService: ContactService | null;
  private lastCoachMessageKey = '';  // Dedup coach messages

  constructor(analyzeService: AnalyzeService, contactService?: ContactService, coachEngine?: CoachEngine) {
    this.analyzeService = analyzeService;
    this.contactService = contactService ?? null;
    this.coachEngine = coachEngine ?? null;
  }

  /** Attach WebSocket server to existing HTTP server */
  attach(server: Server): void {
    this.wss = new WebSocketServer({ server, path: '/ws/clipboard' });

    // 拦截 console 输出，广播系统日志到前端
    this.interceptConsole();

    this.wss.on('connection', (ws) => {
      console.log('[剪贴板监听] 客户端已连接');
      ws.send(JSON.stringify({ type: 'status', enabled: this.enabled }));

      ws.on('message', (data) => {
        try {
          const msg = JSON.parse(data.toString());
          if (msg.type === 'toggle') {
            this.enabled = !this.enabled;
            if (this.enabled) {
              this.startPolling();
            } else {
              this.stopPolling();
            }
            this.broadcast({ type: 'status', enabled: this.enabled });
            console.log(`[剪贴板监听] ${this.enabled ? '已开启' : '已关闭'}`);
          }
          // Relay wechat_result from Python script to all browser clients
          if (msg.type === 'wechat_result') {
            console.log(`[微信监听] 收到分析结果，转发到前端`);
            this.broadcast(msg);
          }
          // Handle wechat_message from Python script for coach engine
          if (msg.type === 'wechat_message') {
            this.handleExternalMessage(msg, '微信').catch((err) => {
              console.error('[教练引擎] 处理消息失败:', err);
            });
          }
          // Relay qq_result from Python script to all browser clients
          if (msg.type === 'qq_result') {
            console.log(`[QQ监听] 收到分析结果，转发到前端`);
            this.broadcast(msg);
          }
          // Handle qq_message from Python script for coach engine
          if (msg.type === 'qq_message') {
            this.handleExternalMessage(msg, 'QQ').catch((err) => {
              console.error('[教练引擎] 处理QQ消息失败:', err);
            });
          }
        } catch { /* ignore bad messages */ }
      });

      ws.on('close', () => {
        console.log('[剪贴板监听] 客户端已断开');
      });
    });
  }

  private startPolling(): void {
    if (this.intervalId) return;
    // Initialize with current clipboard so we don't analyze stale content
    try { this.lastClipboard = clipboardy.readSync(); } catch { this.lastClipboard = ''; }

    this.intervalId = setInterval(() => this.checkClipboard(), 1500);
    console.log('[剪贴板监听] 开始轮询');
  }

  private stopPolling(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
      console.log('[剪贴板监听] 停止轮询');
    }
  }

  private async checkClipboard(): Promise<void> {
    if (this.isAnalyzing) return;

    let current: string;
    try {
      current = clipboardy.readSync();
    } catch {
      return;
    }

    // Only trigger if clipboard changed and has meaningful content
    if (current === this.lastClipboard) return;
    this.lastClipboard = current;

    const trimmed = current.trim();
    if (trimmed.length < 10) return; // Too short to be a chat log

    // Heuristic: check if it looks like chat content (has newlines, some length)
    const lines = trimmed.split('\n').filter(l => l.trim().length > 0);
    if (lines.length < 2) return;

    console.log(`[剪贴板监听] 检测到新内容 (${trimmed.length} 字符, ${lines.length} 行)`);
    this.broadcast({ type: 'detecting', text: trimmed.slice(0, 100) + '...' });

    this.isAnalyzing = true;
    try {
      const { id, report } = await this.analyzeService.analyze(trimmed);
      this.broadcast({ type: 'result', id, report });
      console.log(`[剪贴板监听] 分析完成, 好感度: ${report.favorabilityPercentage}%`);
    } catch (err) {
      const message = err instanceof Error ? err.message : '分析失败';
      this.broadcast({ type: 'error', message });
      console.error('[剪贴板监听] 分析失败:', err);
    } finally {
      this.isAnalyzing = false;
    }
  }

  private async handleExternalMessage(msg: { target?: string; sender?: string; content?: string; time?: string }, source: string): Promise<void> {
    const { target, sender, content } = msg;
    if (!target || !sender || !content) return;

    // Deduplicate: skip if same message just processed
    const msgKey = `${target}:${sender}:${content}`;
    if (msgKey === this.lastCoachMessageKey) return;
    this.lastCoachMessageKey = msgKey;

    // Auto-match or create contact
    if (this.contactService) {
      try {
        this.contactService.getOrCreateByName(target);
      } catch (err) {
        console.error(`[教练引擎] 自动创建联系人失败 (${source}):`, err);
      }
    }

    // Add message to coach context
    if (!this.coachEngine) return;

    const senderType = sender === '用户' ? '用户' as const : '对方' as const;
    this.coachEngine.addMessage(target, senderType, content);
    console.log(`[教练引擎] 添加消息 (${source}): ${target} <- ${sender}`);

    // Only generate suggestions when the other person sends a message
    if (senderType !== '对方') return;

    try {
      const suggestions = await this.coachEngine.generateSuggestions(target);
      this.broadcast({ type: 'coach_suggestion', target, suggestions });
      console.log(`[教练引擎] 生成 ${suggestions.length} 条建议 (${source})`);
    } catch (err) {
      console.error(`[教练引擎] 生成建议失败 (${source}):`, err);
      this.broadcast({ type: 'coach_error', message: 'AI 教练暂时不可用，请稍后重试' });
    }
  }

  private broadcast(data: Record<string, unknown>): void {
    if (!this.wss) return;
    const json = JSON.stringify(data);
    this.wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(json);
      }
    });
  }

  /** 拦截 console.log/warn/error，广播到前端 */
  private interceptConsole(): void {
    const origLog = console.log;
    const origWarn = console.warn;
    const origError = console.error;
    const self = this;
    let broadcasting = false;  // Prevent recursive broadcast

    console.log = function (...args: unknown[]) {
      origLog.apply(console, args);
      if (!broadcasting) {
        broadcasting = true;
        self.broadcastLog('info', args);
        broadcasting = false;
      }
    };
    console.warn = function (...args: unknown[]) {
      origWarn.apply(console, args);
      if (!broadcasting) {
        broadcasting = true;
        self.broadcastLog('warn', args);
        broadcasting = false;
      }
    };
    console.error = function (...args: unknown[]) {
      origError.apply(console, args);
      if (!broadcasting) {
        broadcasting = true;
        self.broadcastLog('error', args);
        broadcasting = false;
      }
    };
  }

  private broadcastLog(level: string, args: unknown[]): void {
    const message = args.map(a => typeof a === 'string' ? a : JSON.stringify(a)).join(' ');
    this.broadcast({ type: 'system_log', level, message, timestamp: new Date().toISOString() });
  }

  destroy(): void {
    this.stopPolling();
    this.wss?.close();
  }
}
