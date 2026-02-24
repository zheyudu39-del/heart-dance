import { describe, it, expect } from 'vitest';
import { DimensionAnalyzer } from '../dimension-analyzer.js';
import { Message, SenderType } from '../types.js';

/** Helper to create a message quickly */
function msg(
  id: number,
  sender: SenderType,
  content: string,
  timestamp: number,
  overrides: Partial<Message> = {},
): Message {
  return {
    id,
    sender,
    content,
    timestamp,
    wordCount: content.replace(/\s/g, '').length,
    hasEmoji: /[\u{1F600}-\u{1F64F}]|[\u{1F300}-\u{1F5FF}]|[\u{2600}-\u{26FF}]|[\u{2764}]/u.test(content),
    hasQuestionMark: content.includes('?') || content.includes('？'),
    ...overrides,
  };
}

const U = SenderType.USER;
const T = SenderType.TARGET;

describe('DimensionAnalyzer', () => {
  const analyzer = new DimensionAnalyzer();

  describe('analyzeEnthusiasm', () => {
    it('should return 0 when no TARGET messages', () => {
      const messages = [msg(1, U, '你好', 1000)];
      expect(analyzer.analyzeEnthusiasm(messages)).toBe(0);
    });

    it('should score higher for longer replies', () => {
      const short = [
        msg(1, U, '你好', 1000),
        msg(2, T, '嗯', 1060),
      ];
      const long = [
        msg(1, U, '你好', 1000),
        msg(2, T, '你好呀，我今天过得很开心，去了公园散步', 1060),
      ];
      const shortScore = analyzer.analyzeEnthusiasm(short);
      const longScore = analyzer.analyzeEnthusiasm(long);
      expect(longScore).toBeGreaterThan(shortScore);
    });

    it('should score higher for faster replies', () => {
      const fast = [
        msg(1, U, '你好', 1000),
        msg(2, T, '你好', 1060), // 1 min reply
      ];
      const slow = [
        msg(1, U, '你好', 1000),
        msg(2, T, '你好', 8200), // 2h reply
      ];
      expect(analyzer.analyzeEnthusiasm(fast)).toBeGreaterThan(analyzer.analyzeEnthusiasm(slow));
    });

    it('should score higher with emoji usage', () => {
      const withEmoji = [
        msg(1, U, '你好', 1000),
        msg(2, T, '你好😊', 1060),
      ];
      const withoutEmoji = [
        msg(1, U, '你好', 1000),
        msg(2, T, '你好', 1060),
      ];
      expect(analyzer.analyzeEnthusiasm(withEmoji)).toBeGreaterThan(
        analyzer.analyzeEnthusiasm(withoutEmoji),
      );
    });

    it('should score higher with exclamation marks', () => {
      const withExcl = [
        msg(1, U, '你好', 1000),
        msg(2, T, '你好！太开心了！', 1060),
      ];
      const withoutExcl = [
        msg(1, U, '你好', 1000),
        msg(2, T, '你好太开心了', 1060),
      ];
      expect(analyzer.analyzeEnthusiasm(withExcl)).toBeGreaterThan(
        analyzer.analyzeEnthusiasm(withoutExcl),
      );
    });

    it('should produce score in [0, 10] range', () => {
      const messages = [
        msg(1, U, '你好', 1000),
        msg(2, T, '你好呀！😊太开心了！我今天做了很多事情呢', 1060),
      ];
      const score = analyzer.analyzeEnthusiasm(messages);
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(10);
    });
  });

  describe('analyzeInitiative', () => {
    it('should return 0 when no TARGET messages', () => {
      const messages = [msg(1, U, '你好', 1000)];
      expect(analyzer.analyzeInitiative(messages)).toBe(0);
    });

    it('should score higher when TARGET initiates conversations', () => {
      // TARGET initiates
      const targetInitiates = [
        msg(1, T, '你好', 1000),
        msg(2, U, '你好', 1060),
      ];
      // USER initiates
      const userInitiates = [
        msg(1, U, '你好', 1000),
        msg(2, T, '你好', 1060),
      ];
      expect(analyzer.analyzeInitiative(targetInitiates)).toBeGreaterThan(
        analyzer.analyzeInitiative(userInitiates),
      );
    });

    it('should score higher when TARGET asks questions', () => {
      const withQuestions = [
        msg(1, U, '你好', 1000),
        msg(2, T, '你好，你在干嘛？', 1060),
      ];
      const withoutQuestions = [
        msg(1, U, '你好', 1000),
        msg(2, T, '你好', 1060),
      ];
      expect(analyzer.analyzeInitiative(withQuestions)).toBeGreaterThan(
        analyzer.analyzeInitiative(withoutQuestions),
      );
    });

    it('should score higher when TARGET sends consecutive messages', () => {
      const consecutive = [
        msg(1, U, '你好', 1000),
        msg(2, T, '你好', 1060),
        msg(3, T, '你在干嘛', 1120),
        msg(4, T, '想你了', 1180),
      ];
      const single = [
        msg(1, U, '你好', 1000),
        msg(2, T, '你好', 1060),
        msg(3, U, '在干嘛', 1120),
        msg(4, T, '看书', 1180),
      ];
      expect(analyzer.analyzeInitiative(consecutive)).toBeGreaterThan(
        analyzer.analyzeInitiative(single),
      );
    });
  });

  describe('analyzeCaring', () => {
    it('should return 0 when no TARGET messages', () => {
      const messages = [msg(1, U, '你好', 1000)];
      expect(analyzer.analyzeCaring(messages)).toBe(0);
    });

    it('should score higher with caring keywords', () => {
      const caring = [
        msg(1, U, '我今天加班', 1000),
        msg(2, T, '辛苦了，注意身体，早点休息', 1060),
      ];
      const notCaring = [
        msg(1, U, '我今天加班', 1000),
        msg(2, T, '哦', 1060),
      ];
      expect(analyzer.analyzeCaring(caring)).toBeGreaterThan(analyzer.analyzeCaring(notCaring));
    });

    it('should detect follow-up questions', () => {
      const withFollowUp = [
        msg(1, U, '我今天不太舒服', 1000),
        msg(2, T, '怎么了？哪里不舒服？', 1060),
      ];
      const withoutFollowUp = [
        msg(1, U, '我今天不太舒服', 1000),
        msg(2, T, '哦好吧', 1060),
      ];
      expect(analyzer.analyzeCaring(withFollowUp)).toBeGreaterThan(
        analyzer.analyzeCaring(withoutFollowUp),
      );
    });
  });

  describe('analyzeIntimacy', () => {
    it('should return 0 when no TARGET messages', () => {
      const messages = [msg(1, U, '你好', 1000)];
      expect(analyzer.analyzeIntimacy(messages)).toBe(0);
    });

    it('should score higher with intimate terms', () => {
      const intimate = [
        msg(1, U, '你好', 1000),
        msg(2, T, '亲爱的，想你了', 1060),
      ];
      const normal = [
        msg(1, U, '你好', 1000),
        msg(2, T, '你好', 1060),
      ];
      expect(analyzer.analyzeIntimacy(intimate)).toBeGreaterThan(
        analyzer.analyzeIntimacy(normal),
      );
    });

    it('should score higher with future-oriented keywords', () => {
      const future = [
        msg(1, U, '你好', 1000),
        msg(2, T, '下次我们一起去看电影吧', 1060),
      ];
      const noFuture = [
        msg(1, U, '你好', 1000),
        msg(2, T, '好的', 1060),
      ];
      expect(analyzer.analyzeIntimacy(future)).toBeGreaterThan(
        analyzer.analyzeIntimacy(noFuture),
      );
    });

    it('should detect exclusive nicknames', () => {
      const withNickname = [
        msg(1, U, '你好', 1000),
        msg(2, T, '小明哥你好呀', 1060),
      ];
      const withoutNickname = [
        msg(1, U, '你好', 1000),
        msg(2, T, '你好', 1060),
      ];
      expect(analyzer.analyzeIntimacy(withNickname)).toBeGreaterThan(
        analyzer.analyzeIntimacy(withoutNickname),
      );
    });
  });

  describe('analyzePositivity', () => {
    it('should return 0 when no TARGET messages', () => {
      const messages = [msg(1, U, '你好', 1000)];
      expect(analyzer.analyzePositivity(messages)).toBe(0);
    });

    it('should score higher with positive keywords', () => {
      const positive = [
        msg(1, U, '你好', 1000),
        msg(2, T, '哈哈太好了，好开心', 1060),
      ];
      const neutral = [
        msg(1, U, '你好', 1000),
        msg(2, T, '知道了', 1060),
      ];
      expect(analyzer.analyzePositivity(positive)).toBeGreaterThan(
        analyzer.analyzePositivity(neutral),
      );
    });

    it('should score lower with negative/dismissive keywords', () => {
      const negative = [
        msg(1, U, '一起吃饭？', 1000),
        msg(2, T, '算了随便吧', 1060),
      ];
      const positive = [
        msg(1, U, '一起吃饭？', 1000),
        msg(2, T, '好的没问题', 1060),
      ];
      expect(analyzer.analyzePositivity(negative)).toBeLessThan(
        analyzer.analyzePositivity(positive),
      );
    });

    it('should treat standalone 嗯 as negative but 嗯嗯 as positive', () => {
      const standaloneEn = [
        msg(1, U, '你好', 1000),
        msg(2, T, '嗯', 1060),
      ];
      const doubleEn = [
        msg(1, U, '你好', 1000),
        msg(2, T, '嗯嗯', 1060),
      ];
      // 嗯嗯 is positive, 嗯 is negative — so 嗯嗯 should score higher
      expect(analyzer.analyzePositivity(doubleEn)).toBeGreaterThan(
        analyzer.analyzePositivity(standaloneEn),
      );
    });

    it('should score higher with positive emojis', () => {
      const withEmoji = [
        msg(1, U, '你好', 1000),
        msg(2, T, '你好😊❤', 1060),
      ];
      const withoutEmoji = [
        msg(1, U, '你好', 1000),
        msg(2, T, '你好', 1060),
      ];
      expect(analyzer.analyzePositivity(withEmoji)).toBeGreaterThan(
        analyzer.analyzePositivity(withoutEmoji),
      );
    });
  });

  describe('analyze (main method)', () => {
    it('should return all dimension scores in [0, 10]', () => {
      const messages = [
        msg(1, U, '你好', 1000),
        msg(2, T, '你好呀😊', 1060),
        msg(3, U, '在干嘛？', 2000),
        msg(4, T, '在看书呢，你呢？', 2060),
      ];
      const scores = analyzer.analyze(messages);

      expect(scores.enthusiasm).toBeGreaterThanOrEqual(0);
      expect(scores.enthusiasm).toBeLessThanOrEqual(10);
      expect(scores.initiative).toBeGreaterThanOrEqual(0);
      expect(scores.initiative).toBeLessThanOrEqual(10);
      expect(scores.caring).toBeGreaterThanOrEqual(0);
      expect(scores.caring).toBeLessThanOrEqual(10);
      expect(scores.intimacy).toBeGreaterThanOrEqual(0);
      expect(scores.intimacy).toBeLessThanOrEqual(10);
      expect(scores.positivity).toBeGreaterThanOrEqual(0);
      expect(scores.positivity).toBeLessThanOrEqual(10);
    });

    it('should return all zeros when no TARGET messages', () => {
      const messages = [msg(1, U, '你好', 1000)];
      const scores = analyzer.analyze(messages);

      expect(scores.enthusiasm).toBe(0);
      expect(scores.initiative).toBe(0);
      expect(scores.caring).toBe(0);
      expect(scores.intimacy).toBe(0);
      expect(scores.positivity).toBe(0);
    });

    it('should produce high scores for an enthusiastic conversation', () => {
      const messages = [
        msg(1, U, '你好', 1000),
        msg(2, T, '你好呀！😊太开心见到你了', 1060),
        msg(3, T, '你今天怎么样？', 1120),
        msg(4, U, '还不错', 1180),
        msg(5, T, '太好了！下次我们一起去吃饭吧😄', 1240),
        msg(6, U, '好呀', 1300),
        msg(7, T, '亲爱的，注意身体哦，别太累了！', 1360),
      ];
      const scores = analyzer.analyze(messages);

      // Enthusiastic conversation should have decent scores
      expect(scores.enthusiasm).toBeGreaterThan(3);
      expect(scores.initiative).toBeGreaterThan(2);
      expect(scores.caring).toBeGreaterThan(1);
      expect(scores.intimacy).toBeGreaterThan(2);
      expect(scores.positivity).toBeGreaterThan(2);
    });

    it('should produce low scores for a cold conversation', () => {
      const messages = [
        msg(1, U, '你好', 1000),
        msg(2, T, '嗯', 8200),  // 2h later, single char
        msg(3, U, '在干嘛', 8260),
        msg(4, T, '随便', 15460), // 2h later
      ];
      const scores = analyzer.analyze(messages);

      expect(scores.enthusiasm).toBeLessThan(4);
      expect(scores.positivity).toBeLessThan(5);
    });
  });

  describe('helper methods', () => {
    it('findReplyPairs should find USER->TARGET pairs', () => {
      const messages = [
        msg(1, U, '你好', 1000),
        msg(2, T, '你好', 1060),
        msg(3, U, '在吗', 2000),
        msg(4, T, '在', 2060),
      ];
      const pairs = analyzer.findReplyPairs(messages);
      expect(pairs).toHaveLength(2);
      expect(pairs[0].original.content).toBe('你好');
      expect(pairs[0].reply.content).toBe('你好');
    });

    it('splitIntoConversations should split by 30min gap', () => {
      const messages = [
        msg(1, U, '你好', 1000),
        msg(2, T, '你好', 1060),
        // 30+ min gap
        msg(3, U, '在吗', 3860),
        msg(4, T, '在', 3920),
      ];
      const convs = analyzer.splitIntoConversations(messages);
      expect(convs).toHaveLength(2);
      expect(convs[0]).toHaveLength(2);
      expect(convs[1]).toHaveLength(2);
    });

    it('countConsecutiveMessages should count streaks of 2+', () => {
      const messages = [
        msg(1, U, '你好', 1000),
        msg(2, T, '你好', 1060),
        msg(3, T, '在干嘛', 1120),
        msg(4, T, '想你了', 1180),
        msg(5, U, '我也想你', 1240),
      ];
      // TARGET has a streak of 3 (msgs 2,3,4)
      expect(analyzer.countConsecutiveMessages(messages, T)).toBe(3);
    });

    it('detectExclusiveNickname should detect 小X pattern', () => {
      const messages = [msg(1, T, '小明你好', 1000)];
      expect(analyzer.detectExclusiveNickname(messages)).toBe(true);
    });

    it('detectExclusiveNickname should return false for no nickname', () => {
      const messages = [msg(1, T, '你好', 1000)];
      expect(analyzer.detectExclusiveNickname(messages)).toBe(false);
    });

    it('countPositiveEmojis should count messages with positive emojis', () => {
      const messages = [
        msg(1, T, '你好😊', 1000),
        msg(2, T, '好的', 1060),
        msg(3, T, '太好了❤', 1120),
      ];
      expect(analyzer.countPositiveEmojis(messages)).toBe(2);
    });
  });
});
