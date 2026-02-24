import { describe, it, expect } from 'vitest';
import { StrategyGenerator } from '../strategy-generator.js';
import { FavorabilityLevel, DimensionScores, Message, SenderType } from '../types.js';

describe('StrategyGenerator', () => {
  const generator = new StrategyGenerator();

  const allLevels = [
    FavorabilityLevel.VERY_COLD,
    FavorabilityLevel.NORMAL_FRIEND,
    FavorabilityLevel.SLIGHT_INTEREST,
    FavorabilityLevel.OBVIOUS_LIKE,
    FavorabilityLevel.DEEP_AMBIGUITY,
  ];

  const defaultScores: DimensionScores = {
    enthusiasm: 5, initiative: 5, caring: 5, intimacy: 5, positivity: 5,
  };

  const sampleMessages: Message[] = [
    { id: 1, sender: SenderType.USER, content: '你好', timestamp: 1000, hasEmoji: false, hasQuestionMark: false, wordCount: 2 },
    { id: 2, sender: SenderType.TARGET, content: '你好呀', timestamp: 2000, hasEmoji: false, hasQuestionMark: false, wordCount: 3 },
  ];

  describe('generateStrategy()', () => {
    it.each(allLevels)('should produce non-empty summary, dos, donts for level %s', (level) => {
      const strategy = generator.generateStrategy(level, defaultScores);
      expect(strategy.summary).toBeTruthy();
      expect(strategy.dos.length).toBeGreaterThan(0);
      expect(strategy.donts.length).toBeGreaterThan(0);
    });

    it('should return correct summary for VERY_COLD', () => {
      const strategy = generator.generateStrategy(FavorabilityLevel.VERY_COLD, defaultScores);
      expect(strategy.summary).toBe('对方态度冷淡，建议降低聊天频率，寻找共同话题突破口');
    });

    it('should return correct summary for DEEP_AMBIGUITY', () => {
      const strategy = generator.generateStrategy(FavorabilityLevel.DEEP_AMBIGUITY, defaultScores);
      expect(strategy.summary).toBe('关系已经很亲密，建议明确关系方向');
    });

    it('should have at least 3 dos items (base + weakest advice) for each level', () => {
      for (const level of allLevels) {
        const strategy = generator.generateStrategy(level, defaultScores);
        // 3 base dos + 1 weakest dimension advice = 4
        expect(strategy.dos.length).toBeGreaterThanOrEqual(4);
      }
    });

    it('should have exactly 3 donts for each level', () => {
      for (const level of allLevels) {
        const strategy = generator.generateStrategy(level, defaultScores);
        expect(strategy.donts.length).toBe(3);
      }
    });
  });

  describe('weakest dimension advice', () => {
    it('should append enthusiasm advice when enthusiasm is lowest', () => {
      const scores: DimensionScores = {
        enthusiasm: 1, initiative: 5, caring: 5, intimacy: 5, positivity: 5,
      };
      const strategy = generator.generateStrategy(FavorabilityLevel.NORMAL_FRIEND, scores);
      expect(strategy.dos).toContain('尝试发送更有趣的内容来激发对方的回复热情');
    });

    it('should append initiative advice when initiative is lowest', () => {
      const scores: DimensionScores = {
        enthusiasm: 5, initiative: 1, caring: 5, intimacy: 5, positivity: 5,
      };
      const strategy = generator.generateStrategy(FavorabilityLevel.NORMAL_FRIEND, scores);
      expect(strategy.dos).toContain('给对方更多主动发起话题的空间');
    });

    it('should append caring advice when caring is lowest', () => {
      const scores: DimensionScores = {
        enthusiasm: 5, initiative: 5, caring: 1, intimacy: 5, positivity: 5,
      };
      const strategy = generator.generateStrategy(FavorabilityLevel.NORMAL_FRIEND, scores);
      expect(strategy.dos).toContain('多关心对方的日常生活和情绪状态');
    });

    it('should append intimacy advice when intimacy is lowest', () => {
      const scores: DimensionScores = {
        enthusiasm: 5, initiative: 5, caring: 5, intimacy: 1, positivity: 5,
      };
      const strategy = generator.generateStrategy(FavorabilityLevel.NORMAL_FRIEND, scores);
      expect(strategy.dos).toContain('适当增加亲密互动，拉近心理距离');
    });

    it('should append positivity advice when positivity is lowest', () => {
      const scores: DimensionScores = {
        enthusiasm: 5, initiative: 5, caring: 5, intimacy: 5, positivity: 1,
      };
      const strategy = generator.generateStrategy(FavorabilityLevel.NORMAL_FRIEND, scores);
      expect(strategy.dos).toContain('保持积极乐观的聊天氛围');
    });

    it('should pick first dimension when all scores are equal', () => {
      const scores: DimensionScores = {
        enthusiasm: 5, initiative: 5, caring: 5, intimacy: 5, positivity: 5,
      };
      const strategy = generator.generateStrategy(FavorabilityLevel.NORMAL_FRIEND, scores);
      // When all equal, enthusiasm is first in iteration order
      expect(strategy.dos).toContain('尝试发送更有趣的内容来激发对方的回复热情');
    });
  });

  describe('generateSuggestedReplies()', () => {
    it.each(allLevels)('should return non-empty replies for level %s', (level) => {
      const replies = generator.generateSuggestedReplies(level, sampleMessages);
      expect(replies.length).toBeGreaterThan(0);
      for (const reply of replies) {
        expect(reply).toBeTruthy();
      }
    });

    it('should return exactly 3 replies for each level', () => {
      for (const level of allLevels) {
        const replies = generator.generateSuggestedReplies(level, sampleMessages);
        expect(replies.length).toBe(3);
      }
    });

    it('should return correct replies for VERY_COLD', () => {
      const replies = generator.generateSuggestedReplies(FavorabilityLevel.VERY_COLD, sampleMessages);
      expect(replies).toContain('今天看到个挺有意思的事，跟你说说');
    });

    it('should return correct replies for DEEP_AMBIGUITY', () => {
      const replies = generator.generateSuggestedReplies(FavorabilityLevel.DEEP_AMBIGUITY, sampleMessages);
      expect(replies).toContain('我发现我好像真的有点喜欢你');
    });
  });
});
