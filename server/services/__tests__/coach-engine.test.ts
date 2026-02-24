import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CoachEngine } from '../coach-engine.js';

// Mock OpenAI
vi.mock('openai', () => {
  const mockCreate = vi.fn();
  return {
    default: class {
      chat = { completions: { create: mockCreate } };
    },
    __mockCreate: mockCreate,
  };
});

async function getMockCreate() {
  const mod = await import('openai');
  return (mod as unknown as { __mockCreate: ReturnType<typeof vi.fn> }).__mockCreate;
}

describe('CoachEngine', () => {
  let engine: CoachEngine;
  let mockCreate: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.clearAllMocks();
    engine = new CoachEngine('test-api-key');
    mockCreate = await getMockCreate();
  });

  describe('addMessage', () => {
    it('should add messages to context for a target', () => {
      engine.addMessage('小明', '对方', '你好呀');
      const ctx = engine.getContext('小明');
      expect(ctx).toHaveLength(1);
      expect(ctx[0].sender).toBe('对方');
      expect(ctx[0].content).toBe('你好呀');
      expect(ctx[0].time).toBeTruthy();
    });

    it('should keep only the last 20 messages per target', () => {
      for (let i = 0; i < 25; i++) {
        engine.addMessage('小明', '对方', `消息${i}`);
      }
      const ctx = engine.getContext('小明');
      expect(ctx).toHaveLength(20);
      expect(ctx[0].content).toBe('消息5');
      expect(ctx[19].content).toBe('消息24');
    });

    it('should maintain separate contexts for different targets', () => {
      engine.addMessage('小明', '对方', '你好');
      engine.addMessage('小红', '用户', '嗨');
      expect(engine.getContext('小明')).toHaveLength(1);
      expect(engine.getContext('小红')).toHaveLength(1);
    });

    it('should return empty array for unknown target', () => {
      expect(engine.getContext('不存在')).toEqual([]);
    });
  });

  describe('generateSuggestions', () => {
    it('should throw error when no context exists for target', async () => {
      await expect(engine.generateSuggestions('小明')).rejects.toThrow(
        'AI 教练暂时不可用，请稍后重试',
      );
    });

    it('should call DeepSeek API and return suggestions', async () => {
      engine.addMessage('小明', '对方', '今天天气真好');

      mockCreate.mockResolvedValueOnce({
        choices: [
          {
            message: {
              content: JSON.stringify({
                suggestions: [
                  { reply: '是呀，要不要出去走走？', strategy: '借天气话题制造见面机会' },
                  { reply: '对呀！你今天有什么安排吗？', strategy: '自然延续话题，了解对方计划' },
                ],
              }),
            },
          },
        ],
      });

      const suggestions = await engine.generateSuggestions('小明');
      expect(suggestions).toHaveLength(2);
      expect(suggestions[0].reply).toBe('是呀，要不要出去走走？');
      expect(suggestions[0].strategy).toBe('借天气话题制造见面机会');
      expect(suggestions[1].reply).toBe('对呀！你今天有什么安排吗？');

      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          model: 'deepseek-chat',
          temperature: 0.5,
          max_tokens: 1000,
          response_format: { type: 'json_object' },
        }),
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      );
    });

    it('should throw error when API returns empty response', async () => {
      engine.addMessage('小明', '对方', '你好');

      mockCreate.mockResolvedValueOnce({
        choices: [{ message: { content: null } }],
      });

      await expect(engine.generateSuggestions('小明')).rejects.toThrow(
        'AI 教练暂时不可用，请稍后重试',
      );
    });

    it('should throw error when API call fails', async () => {
      engine.addMessage('小明', '对方', '你好');

      mockCreate.mockRejectedValueOnce(new Error('Network error'));

      await expect(engine.generateSuggestions('小明')).rejects.toThrow(
        'AI 教练暂时不可用，请稍后重试',
      );
    });

    it('should throw error when API returns invalid JSON structure', async () => {
      engine.addMessage('小明', '对方', '你好');

      mockCreate.mockResolvedValueOnce({
        choices: [{ message: { content: '{"invalid": true}' } }],
      });

      await expect(engine.generateSuggestions('小明')).rejects.toThrow(
        'AI 教练暂时不可用，请稍后重试',
      );
    });

    it('should filter out suggestions with empty reply or strategy', async () => {
      engine.addMessage('小明', '对方', '你好');

      mockCreate.mockResolvedValueOnce({
        choices: [
          {
            message: {
              content: JSON.stringify({
                suggestions: [
                  { reply: '有效回复', strategy: '有效策略' },
                  { reply: '', strategy: '策略' },
                  { reply: '回复', strategy: '' },
                ],
              }),
            },
          },
        ],
      });

      const suggestions = await engine.generateSuggestions('小明');
      expect(suggestions).toHaveLength(1);
      expect(suggestions[0].reply).toBe('有效回复');
    });
  });
});
