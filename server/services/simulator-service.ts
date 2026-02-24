import { randomUUID } from 'crypto';
import OpenAI from 'openai';
import type { ContactService } from './contact-service.js';
import { type AIModelId, getAvailableProviders, getDefaultModelId, createAIClient } from './ai-provider.js';

/** 模拟对话中的单条消息 */
export interface SimMessage {
  role: 'user' | 'assistant';
  content: string;
}

/** 模拟会话 */
export interface SimulatorSession {
  id: string;
  scenario: string;
  contactId?: number;
  messages: SimMessage[];
  systemPrompt: string;
  lastActiveAt: number;
}

/** 模拟回复结果 */
export interface SimReply {
  reply: string;
  hint: string;
}

/** 场景验证错误 */
export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

/** 会话未找到错误 */
export class SessionNotFoundError extends Error {
  constructor() {
    super('模拟会话不存在或已过期');
    this.name = 'SessionNotFoundError';
  }
}

/** AI 服务错误 */
export class AIServiceError extends Error {
  constructor() {
    super('AI 服务暂时不可用，请稍后重试');
    this.name = 'AIServiceError';
  }
}

const SESSION_EXPIRY_MS = 30 * 60 * 1000; // 30 分钟
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000; // 5 分钟
const MAX_CONTEXT_MESSAGES = 30;

export class SimulatorService {
  private sessions: Map<string, SimulatorSession> = new Map();
  private clients: Map<AIModelId, { client: OpenAI; model: string }> = new Map();
  private contactService: ContactService;
  private cleanupInterval: ReturnType<typeof setInterval>;

  constructor(contactService: ContactService, apiKey?: string) {
    const providers = getAvailableProviders();
    if (apiKey) {
      // 兼容旧的单 key 构造方式
      this.clients.set('deepseek', {
        client: new OpenAI({ apiKey, baseURL: 'https://api.deepseek.com' }),
        model: 'deepseek-chat',
      });
    } else {
      for (const [id, config] of providers) {
        this.clients.set(id, { client: createAIClient(config), model: config.model });
      }
    }
    if (this.clients.size === 0) {
      throw new Error('无可用 AI 服务');
    }
    this.contactService = contactService;
    this.cleanupInterval = setInterval(() => this.cleanupExpiredSessions(), CLEANUP_INTERVAL_MS);
  }

  /** 创建新会话，生成第一条模拟回复 */
  async startSession(scenario: string, contactId?: number): Promise<{ sessionId: string } & SimReply> {
    this.validateScenario(scenario);

    const systemPrompt = this.buildSystemPrompt(scenario, contactId);
    const session: SimulatorSession = {
      id: randomUUID(),
      scenario,
      contactId,
      messages: [],
      systemPrompt,
      lastActiveAt: Date.now(),
    };
    this.sessions.set(session.id, session);

    const reply = await this.callAI(session);
    session.messages.push({ role: 'assistant', content: reply.reply });

    return { sessionId: session.id, ...reply };
  }

  /** 在已有会话中发送消息，获取模拟回复 */
  async chat(sessionId: string, message: string): Promise<SimReply> {
    const session = this.sessions.get(sessionId);
    if (!session) throw new SessionNotFoundError();

    if (!message || !message.trim()) {
      throw new ValidationError('消息内容不能为空');
    }

    session.messages.push({ role: 'user', content: message });
    session.lastActiveAt = Date.now();

    const reply = await this.callAI(session);
    session.messages.push({ role: 'assistant', content: reply.reply });

    return reply;
  }

  /** 重新开始会话 — 保留场景和联系人，清空对话 */
  async restart(sessionId: string): Promise<{ sessionId: string } & SimReply> {
    const session = this.sessions.get(sessionId);
    if (!session) throw new SessionNotFoundError();

    session.messages = [];
    session.lastActiveAt = Date.now();

    const reply = await this.callAI(session);
    session.messages.push({ role: 'assistant', content: reply.reply });

    return { sessionId: session.id, ...reply };
  }

  /** 构建 system prompt */
  private buildSystemPrompt(scenario: string, contactId?: number): string {
    let contactBlock = '';

    if (contactId != null) {
      try {
        const detail = this.contactService.getContactById(contactId);
        if (detail && detail.records && detail.records.length > 0) {
          const latest = detail.records[0];
          contactBlock = `\n## 对方画像\n- 好感度等级：${latest.level}（${latest.favorabilityPercentage}%）\n`;
        }
      } catch {
        // 联系人不存在，静默使用通用 prompt
      }
    }

    if (contactBlock) {
      return `你是一个聊天模拟器，模拟一个特定的人和用户聊天。

## 场景背景
${scenario}
${contactBlock}
## 要求
- 根据以上画像模拟对方的回复风格
- 好感度低的对方回复应更冷淡简短，好感度高的应更热情主动
- 每次回复同时给出一条简短的策略提示

## 输出格式
严格返回 JSON：{ "reply": "模拟回复", "hint": "策略提示" }`;
    }

    return `你是一个聊天模拟器，模拟一个正在和用户聊天的异性。

## 场景背景
${scenario}

## 要求
- 模拟对方的回复，语气自然，符合场景
- 回复要有情感层次，不要太机械
- 每次回复同时给出一条简短的策略提示，说明对方回复背后的心理动机

## 输出格式
严格返回 JSON：{ "reply": "模拟回复", "hint": "策略提示" }`;
  }

  /** 调用 AI API（自动选择可用模型） */
  private async callAI(session: SimulatorSession): Promise<SimReply> {
    const contextMessages = session.messages.slice(-MAX_CONTEXT_MESSAGES);
    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: session.systemPrompt },
      ...contextMessages,
    ];

    // 如果没有用户消息（首次），添加一个触发消息
    if (contextMessages.length === 0) {
      messages.push({ role: 'user', content: '（场景开始，请模拟对方发来的第一条消息）' });
    }

    // 尝试所有可用的 AI 客户端
    const defaultId = getDefaultModelId();
    const orderedClients = [...this.clients.entries()].sort(([a], [b]) => {
      if (a === defaultId) return -1;
      if (b === defaultId) return 1;
      return 0;
    });

    for (const [, { client, model }] of orderedClients) {
      try {
        const response = await client.chat.completions.create({
          model,
          messages,
          temperature: 0.7,
          max_tokens: 1000,
          response_format: { type: 'json_object' },
        });

        const content = response.choices[0]?.message?.content;
        if (!content) continue;

        const parsed = JSON.parse(content) as { reply?: string; hint?: string };
        return {
          reply: String(parsed.reply || '...'),
          hint: String(parsed.hint || ''),
        };
      } catch {
        continue;
      }
    }

    throw new AIServiceError();
  }

  /** 验证场景描述 */
  private validateScenario(scenario: string): void {
    if (!scenario || !scenario.trim()) {
      throw new ValidationError('场景描述不能为空');
    }
    if (scenario.length > 500) {
      throw new ValidationError('场景描述不能超过500个字符');
    }
  }

  /** 清理过期会话 */
  private cleanupExpiredSessions(): void {
    const now = Date.now();
    for (const [id, session] of this.sessions) {
      if (now - session.lastActiveAt > SESSION_EXPIRY_MS) {
        this.sessions.delete(id);
      }
    }
  }

  /** 销毁服务 */
  destroy(): void {
    clearInterval(this.cleanupInterval);
    this.sessions.clear();
  }
}
