import { describe, it, expect } from 'vitest';
import { analyzeChatSentiment } from '../analyzer.js';
import { FavorabilityLevel } from '../types.js';
import { EmptyInputError, ParseError, InsufficientDataError } from '../errors.js';

describe('analyzeChatSentiment', () => {
  describe('warm conversation → high favorability', () => {
    it('should return OBVIOUS_LIKE or DEEP_AMBIGUITY for a warm conversation', () => {
      const input = `[用户] 14:00 你在干嘛呀
[对方] 14:02 在看电影呢～你呢？😊
[用户] 14:03 我在加班...
[对方] 14:03 辛苦啦！别太累了，注意身体哦
[对方] 14:04 加完班要好好休息！
[用户] 14:10 嗯嗯 谢谢关心
[对方] 14:10 嗯嗯，下次一起看电影呀😊
[用户] 14:12 好呀 看什么电影？
[对方] 14:12 我们一起选！你喜欢什么类型的？`;

      const report = analyzeChatSentiment(input);

      expect([FavorabilityLevel.OBVIOUS_LIKE, FavorabilityLevel.DEEP_AMBIGUITY]).toContain(
        report.level,
      );
      expect(report.favorabilityPercentage).toBeGreaterThan(50);
    });
  });

  describe('cold conversation → low favorability', () => {
    it('should return VERY_COLD for a cold conversation', () => {
      const input = `[用户] 10:00 早上好
[对方] 12:30 嗯
[用户] 12:35 中午吃什么
[对方] 15:00 随便
[用户] 15:05 晚上一起吃饭？
[对方] 18:00 再说吧`;

      const report = analyzeChatSentiment(input);

      expect(report.level).toBe(FavorabilityLevel.VERY_COLD);
      expect(report.favorabilityPercentage).toBeLessThanOrEqual(20);
    });
  });

  describe('report completeness', () => {
    it('should return a report with all required fields', () => {
      const input = `[用户] 14:00 你好
[对方] 14:05 你好呀
[用户] 14:06 在干嘛
[对方] 14:08 在看书呢`;

      const report = analyzeChatSentiment(input);

      // favorabilityPercentage
      expect(report.favorabilityPercentage).toBeGreaterThanOrEqual(0);
      expect(report.favorabilityPercentage).toBeLessThanOrEqual(100);

      // level
      expect(Object.values(FavorabilityLevel)).toContain(report.level);

      // dimensionScores - all five dimensions present and in range
      expect(report.dimensionScores.enthusiasm).toBeGreaterThanOrEqual(0);
      expect(report.dimensionScores.enthusiasm).toBeLessThanOrEqual(10);
      expect(report.dimensionScores.initiative).toBeGreaterThanOrEqual(0);
      expect(report.dimensionScores.initiative).toBeLessThanOrEqual(10);
      expect(report.dimensionScores.caring).toBeGreaterThanOrEqual(0);
      expect(report.dimensionScores.caring).toBeLessThanOrEqual(10);
      expect(report.dimensionScores.intimacy).toBeGreaterThanOrEqual(0);
      expect(report.dimensionScores.intimacy).toBeLessThanOrEqual(10);
      expect(report.dimensionScores.positivity).toBeGreaterThanOrEqual(0);
      expect(report.dimensionScores.positivity).toBeLessThanOrEqual(10);

      // attitudeAnalysis - non-empty string
      expect(typeof report.attitudeAnalysis).toBe('string');
      expect(report.attitudeAnalysis.length).toBeGreaterThan(0);

      // strategy - complete
      expect(report.strategy.summary.length).toBeGreaterThan(0);
      expect(report.strategy.dos.length).toBeGreaterThan(0);
      expect(report.strategy.donts.length).toBeGreaterThan(0);

      // suggestedReplies - at least one
      expect(report.suggestedReplies.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('warning when TARGET messages < 3', () => {
    it('should include warning when target has fewer than 3 messages', () => {
      const input = `[用户] 10:00 你好
[对方] 10:05 你好
[用户] 10:06 在干嘛
[对方] 10:10 看书`;

      const report = analyzeChatSentiment(input);

      expect(report.warning).toBe('对方消息少于3条，样本量不足可能影响分析准确性');
    });

    it('should not include warning when target has 3 or more messages', () => {
      const input = `[用户] 10:00 你好
[对方] 10:05 你好呀
[用户] 10:06 在干嘛
[对方] 10:08 在看书
[用户] 10:10 看什么书
[对方] 10:12 一本小说`;

      const report = analyzeChatSentiment(input);

      expect(report.warning).toBeUndefined();
    });
  });

  describe('error propagation', () => {
    it('should throw EmptyInputError for empty input', () => {
      expect(() => analyzeChatSentiment('')).toThrow(EmptyInputError);
    });

    it('should throw ParseError for invalid format', () => {
      expect(() => analyzeChatSentiment('这不是有效的聊天记录')).toThrow(ParseError);
    });

    it('should throw InsufficientDataError for single-party messages', () => {
      expect(() =>
        analyzeChatSentiment('[用户] 10:00 你好\n[用户] 10:01 在吗'),
      ).toThrow(InsufficientDataError);
    });
  });

  describe('idempotency', () => {
    it('should return identical results for the same input', () => {
      const input = `[用户] 14:00 你在干嘛呀
[对方] 14:02 在看电影呢～你呢？😊
[用户] 14:03 我在加班...
[对方] 14:03 辛苦啦！别太累了，注意身体哦
[对方] 14:04 加完班要好好休息！
[用户] 14:10 嗯嗯 谢谢关心
[对方] 14:10 嗯嗯，下次一起看电影呀`;

      const report1 = analyzeChatSentiment(input);
      const report2 = analyzeChatSentiment(input);

      expect(report1.favorabilityPercentage).toBe(report2.favorabilityPercentage);
      expect(report1.level).toBe(report2.level);
      expect(report1.dimensionScores).toEqual(report2.dimensionScores);
      expect(report1.attitudeAnalysis).toBe(report2.attitudeAnalysis);
      expect(report1.strategy).toEqual(report2.strategy);
      expect(report1.suggestedReplies).toEqual(report2.suggestedReplies);
      expect(report1.warning).toBe(report2.warning);
    });
  });
});
