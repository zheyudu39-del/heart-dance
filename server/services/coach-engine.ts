import OpenAI from 'openai';
import { type AIModelId, getAvailableProviders, createAIClient, getDefaultModelId } from './ai-provider.js';

/** 消息上下文 */
export interface MessageContext {
  sender: '用户' | '对方';
  content: string;
  time: string;
}

/** 教练回复建议 */
export interface CoachSuggestion {
  reply: string;       // 建议的回复文本
  strategy: string;    // 策略说明
}

const MAX_CONTEXT_MESSAGES = 20;

const COACH_SYSTEM_PROMPT = `你是一位实时聊天教练，专注于帮助用户在对话中做出最佳回复。

## 任务
根据最近的聊天上下文，生成 2-3 条自然、有策略的回复建议。

## 要求
- 每条建议包含具体的回复文本和简短的策略说明
- 回复要自然，符合聊天语境，不要太刻意
- 策略说明简洁，一句话解释为什么推荐这样回复
- 考虑对话节奏和情感氛围
- 回复风格要贴近日常聊天，避免过于正式

## 输出格式
严格返回以下 JSON 格式（不要包含任何其他文字）：
{
  "suggestions": [
    { "reply": "回复文本", "strategy": "策略说明" },
    { "reply": "回复文本", "strategy": "策略说明" }
  ]
}`;

export class CoachEngine {
  private contextMap: Map<string, MessageContext[]> = new Map();
  private clients: Map<AIModelId, { client: OpenAI; model: string }> = new Map();
  private generatingFor: Set<string> = new Set();  // Prevent concurrent generation for same target

  constructor(apiKey?: string) {
    if (apiKey) {
      this.clients.set('deepseek', {
        client: new OpenAI({ apiKey, baseURL: 'https://api.deepseek.com' }),
        model: 'deepseek-chat',
      });
    } else {
      const providers = getAvailableProviders();
      for (const [id, config] of providers) {
        this.clients.set(id, { client: createAIClient(config), model: config.model });
      }
    }
    if (this.clients.size === 0) {
      throw new Error('DEEPSEEK_API_KEY 未配置');
    }
  }

  /** 添加消息到指定目标的上下文 */
  addMessage(target: string, sender: '用户' | '对方', content: string): void {
    if (!this.contextMap.has(target)) {
      this.contextMap.set(target, []);
    }
    const messages = this.contextMap.get(target)!;
    messages.push({
      sender,
      content,
      time: new Date().toISOString(),
    });
    // 只保留最近 20 条
    if (messages.length > MAX_CONTEXT_MESSAGES) {
      messages.splice(0, messages.length - MAX_CONTEXT_MESSAGES);
    }
  }

  /** 获取指定目标的上下文消息（用于测试） */
  getContext(target: string): MessageContext[] {
    return this.contextMap.get(target) || [];
  }

  /** 调用 AI API 生成回复建议 */
  async generateSuggestions(target: string): Promise<CoachSuggestion[]> {
    const messages = this.contextMap.get(target);
    if (!messages || messages.length === 0) {
      throw new Error('AI 教练暂时不可用，请稍后重试');
    }

    // Prevent concurrent generation for the same target
    if (this.generatingFor.has(target)) {
      throw new Error('正在生成建议中，请稍候');
    }
    this.generatingFor.add(target);

    const chatContext = messages
      .map((m) => `[${m.time}] ${m.sender}: ${m.content}`)
      .join('\n');

    const userPrompt = `以下是与「${target}」的最近聊天记录：\n\n${chatContext}\n\n请根据以上对话上下文，生成 2-3 条回复建议。`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);

    // 尝试所有可用的 AI 客户端
    const defaultId = getDefaultModelId();
    const orderedClients = [...this.clients.entries()].sort(([a], [b]) => {
      if (a === defaultId) return -1;
      if (b === defaultId) return 1;
      return 0;
    });

    try {
      for (const [id, { client, model }] of orderedClients) {
        try {
          const response = await client.chat.completions.create(
            {
              model,
              messages: [
                { role: 'system', content: COACH_SYSTEM_PROMPT },
                { role: 'user', content: userPrompt },
              ],
              temperature: 0.5,
              max_tokens: 1000,
              response_format: { type: 'json_object' },
            },
            { signal: controller.signal },
          );

          clearTimeout(timeout);

          const content = response.choices[0]?.message?.content;
          if (!content) continue;

          const parsed = JSON.parse(content) as { suggestions?: unknown[] };
          return validateSuggestions(parsed);
        } catch (error: unknown) {
          if (error instanceof Error && error.name === 'AbortError') {
            clearTimeout(timeout);
            throw new Error('AI 教练请求超时，请稍后重试');
          }
          // Log the actual error for debugging
          const errMsg = error instanceof Error ? error.message : String(error);
          console.error(`[教练引擎] ${id}/${model} 调用失败: ${errMsg}`);
          // Surface specific API errors to the user
          if (errMsg.includes('402') || errMsg.includes('Insufficient Balance')) {
            clearTimeout(timeout);
            throw new Error('AI 教练不可用：API 余额不足，请充值后重试');
          }
          if (errMsg.includes('401') || errMsg.includes('Incorrect API key') || errMsg.includes('invalid_api_key')) {
            clearTimeout(timeout);
            throw new Error('AI 教练不可用：API Key 无效，请检查配置');
          }
          continue;
        }
      }

      clearTimeout(timeout);
      throw new Error('AI 教练暂时不可用，请稍后重试');
    } finally {
      this.generatingFor.delete(target);
    }
  }
}

function validateSuggestions(raw: { suggestions?: unknown[] }): CoachSuggestion[] {
  if (!raw.suggestions || !Array.isArray(raw.suggestions) || raw.suggestions.length === 0) {
    throw new Error('AI 教练暂时不可用，请稍后重试');
  }

  return raw.suggestions
    .filter(
      (s): s is { reply: string; strategy: string } =>
        typeof s === 'object' &&
        s !== null &&
        typeof (s as Record<string, unknown>).reply === 'string' &&
        typeof (s as Record<string, unknown>).strategy === 'string' &&
        (s as Record<string, unknown>).reply !== '' &&
        (s as Record<string, unknown>).strategy !== '',
    )
    .map((s) => ({ reply: s.reply, strategy: s.strategy }));
}
