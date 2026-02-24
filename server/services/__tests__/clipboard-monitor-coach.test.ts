import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { WebSocket, WebSocketServer } from 'ws';
import { createServer, type Server } from 'http';
import { ClipboardMonitor } from '../clipboard-monitor.js';
import type { AnalyzeService } from '../analyze-service.js';
import type { ContactService } from '../contact-service.js';
import type { CoachEngine } from '../coach-engine.js';

function collectMessages(ws: WebSocket, count: number, timeoutMs = 3000): Promise<Record<string, unknown>[]> {
  return new Promise((resolve, reject) => {
    const msgs: Record<string, unknown>[] = [];
    const timer = setTimeout(() => resolve(msgs), timeoutMs);
    ws.on('message', (data) => {
      msgs.push(JSON.parse(data.toString()));
      if (msgs.length >= count) {
        clearTimeout(timer);
        resolve(msgs);
      }
    });
  });
}

function createMockAnalyzeService(): AnalyzeService {
  return { analyze: vi.fn() } as unknown as AnalyzeService;
}

function createMockContactService() {
  return {
    getOrCreateByName: vi.fn().mockReturnValue({ id: 1, name: '小明' }),
    createContact: vi.fn(),
    getAllContacts: vi.fn(),
    getContactById: vi.fn(),
    deleteContact: vi.fn(),
  } as unknown as ContactService & { getOrCreateByName: ReturnType<typeof vi.fn> };
}

function createMockCoachEngine() {
  return {
    addMessage: vi.fn(),
    generateSuggestions: vi.fn().mockResolvedValue([
      { reply: '你好呀', strategy: '保持友好' },
      { reply: '最近怎么样', strategy: '表达关心' },
    ]),
    getContext: vi.fn().mockReturnValue([]),
  } as unknown as CoachEngine & {
    addMessage: ReturnType<typeof vi.fn>;
    generateSuggestions: ReturnType<typeof vi.fn>;
  };
}

describe('ClipboardMonitor coach integration', () => {
  let httpServer: Server;
  let monitor: ClipboardMonitor;
  let mockAnalyze: AnalyzeService;
  let mockContact: ReturnType<typeof createMockContactService>;
  let mockCoach: ReturnType<typeof createMockCoachEngine>;
  let port: number;
  let clientWs: WebSocket | null = null;

  beforeEach(async () => {
    mockAnalyze = createMockAnalyzeService();
    mockContact = createMockContactService();
    mockCoach = createMockCoachEngine();

    monitor = new ClipboardMonitor(mockAnalyze, mockContact, mockCoach);
    httpServer = createServer();
    monitor.attach(httpServer);

    await new Promise<void>((resolve) => {
      httpServer.listen(0, () => {
        port = (httpServer.address() as { port: number }).port;
        resolve();
      });
    });
  });

  afterEach(async () => {
    if (clientWs && clientWs.readyState === WebSocket.OPEN) {
      clientWs.close();
      await new Promise((r) => setTimeout(r, 50));
    }
    clientWs = null;
    monitor.destroy();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  });

  function connectWs(): Promise<WebSocket> {
    return new Promise((resolve) => {
      const ws = new WebSocket(`ws://localhost:${port}/ws/clipboard`);
      ws.on('open', () => {
        clientWs = ws;
        resolve(ws);
      });
    });
  }

  it('should call getOrCreateByName and addMessage on wechat_message from user', async () => {
    const ws = await connectWs();
    // Expect: 1 status message (initial), then no coach_suggestion since sender is 用户
    const msgPromise = collectMessages(ws, 2, 500);

    ws.send(JSON.stringify({
      type: 'wechat_message',
      target: '小明',
      sender: '用户',
      content: '你好',
      time: '2024-01-01T00:00:00Z',
    }));

    await msgPromise;

    expect(mockContact.getOrCreateByName).toHaveBeenCalledWith('小明');
    expect(mockCoach.addMessage).toHaveBeenCalledWith('小明', '用户', '你好');
    expect(mockCoach.generateSuggestions).not.toHaveBeenCalled();
  });

  it('should broadcast coach_suggestion when sender is 对方', async () => {
    const ws = await connectWs();
    // Expect: 1 status + 1 coach_suggestion = 2 messages
    const msgPromise = collectMessages(ws, 2, 3000);

    ws.send(JSON.stringify({
      type: 'wechat_message',
      target: '小明',
      sender: '对方',
      content: '在干嘛呢',
      time: '2024-01-01T00:00:00Z',
    }));

    const msgs = await msgPromise;
    const suggestion = msgs.find((m) => m.type === 'coach_suggestion');
    expect(suggestion).toBeDefined();
    expect(suggestion!.target).toBe('小明');
    expect(suggestion!.suggestions).toHaveLength(2);
  });

  it('should broadcast coach_error when generateSuggestions fails', async () => {
    mockCoach.generateSuggestions.mockRejectedValueOnce(new Error('API failed'));

    const ws = await connectWs();
    const msgPromise = collectMessages(ws, 2, 3000);

    ws.send(JSON.stringify({
      type: 'wechat_message',
      target: '小明',
      sender: '对方',
      content: '你好',
      time: '2024-01-01T00:00:00Z',
    }));

    const msgs = await msgPromise;
    const errorMsg = msgs.find((m) => m.type === 'coach_error');
    expect(errorMsg).toBeDefined();
    expect(errorMsg!.message).toBe('AI 教练暂时不可用，请稍后重试');
  });

  it('should still create contact but skip coach when coachEngine is not provided', async () => {
    // Tear down current setup
    monitor.destroy();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));

    const monitorNoCoach = new ClipboardMonitor(mockAnalyze, mockContact);
    httpServer = createServer();
    monitorNoCoach.attach(httpServer);

    await new Promise<void>((resolve) => {
      httpServer.listen(0, () => {
        port = (httpServer.address() as { port: number }).port;
        resolve();
      });
    });

    // Replace monitor for afterEach cleanup
    monitor = monitorNoCoach;

    const ws = await connectWs();
    const msgPromise = collectMessages(ws, 2, 500);

    ws.send(JSON.stringify({
      type: 'wechat_message',
      target: '小明',
      sender: '对方',
      content: '你好',
      time: '2024-01-01T00:00:00Z',
    }));

    await msgPromise;

    expect(mockContact.getOrCreateByName).toHaveBeenCalledWith('小明');
    expect(mockCoach.addMessage).not.toHaveBeenCalled();
  });

  it('should ignore wechat_message with missing fields', async () => {
    const ws = await connectWs();
    const msgPromise = collectMessages(ws, 2, 500);

    ws.send(JSON.stringify({
      type: 'wechat_message',
      target: '小明',
      // missing sender and content
    }));

    await msgPromise;

    expect(mockContact.getOrCreateByName).not.toHaveBeenCalled();
    expect(mockCoach.addMessage).not.toHaveBeenCalled();
  });
});
