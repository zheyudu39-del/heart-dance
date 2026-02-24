import { describe, it, expect } from 'vitest';
import { StyleAnalyzer } from '../style-analyzer.js';
import { Message, SenderType } from '../types.js';

function makeMessage(
  id: number,
  sender: SenderType,
  content: string,
  timestamp: number,
): Message {
  const hasEmoji =
    /[\u{1F600}-\u{1F64F}]|[\u{1F300}-\u{1F5FF}]|[\u{1F680}-\u{1F6FF}]|\[表情\]|\[动画表情\]/u.test(
      content,
    );
  return {
    id,
    sender,
    content,
    timestamp,
    hasEmoji,
    hasQuestionMark: content.includes('?') || content.includes('？'),
    wordCount: content.replace(/\s/g, '').length,
  };
}

describe('StyleAnalyzer', () => {
  const analyzer = new StyleAnalyzer();

  describe('basic dual-side analysis', () => {
    it('should compute correct message counts', () => {
      const messages: Message[] = [
        makeMessage(1, SenderType.USER, '你好呀', 1000),
        makeMessage(2, SenderType.TARGET, '你好', 1060),
        makeMessage(3, SenderType.USER, '在干嘛呢', 1120),
        makeMessage(4, SenderType.TARGET, '在看书', 1180),
        makeMessage(5, SenderType.USER, '看什么书', 1240),
      ];

      const result = analyzer.analyze(messages);

      expect(result.metrics.userMessageCount).toBe(3);
      expect(result.metrics.targetMessageCount).toBe(2);
      expect(result.singleSideOnly).toBeUndefined();
    });

    it('should compute average message lengths', () => {
      const messages: Message[] = [
        makeMessage(1, SenderType.USER, '你好', 1000),       // 2 chars
        makeMessage(2, SenderType.USER, '你好呀呀', 1060),   // 4 chars
        makeMessage(3, SenderType.TARGET, '嗯嗯嗯', 1120),   // 3 chars
      ];

      const result = analyzer.analyze(messages);

      expect(result.metrics.userAvgLength).toBe(3);    // (2+4)/2
      expect(result.metrics.targetAvgLength).toBe(3);  // 3/1
    });
  });

  describe('topic initiation detection', () => {
    it('should detect first message as topic initiation', () => {
      const messages: Message[] = [
        makeMessage(1, SenderType.USER, '你好', 1000),
        makeMessage(2, SenderType.TARGET, '你好呀', 1060),
      ];

      const result = analyzer.analyze(messages);

      // Only 1 initiation (first message by USER), no gap > 5min
      expect(result.metrics.userInitiateRatio).toBe(1);
      expect(result.metrics.targetInitiateRatio).toBe(0);
    });

    it('should detect new topic after 5+ minute gap', () => {
      const messages: Message[] = [
        makeMessage(1, SenderType.USER, '你好', 1000),
        makeMessage(2, SenderType.TARGET, '你好呀', 1060),
        // Gap of 6 minutes (360 seconds) > 300 seconds threshold
        makeMessage(3, SenderType.TARGET, '对了你吃饭了吗', 1060 + 360),
        makeMessage(4, SenderType.USER, '还没呢', 1060 + 420),
      ];

      const result = analyzer.analyze(messages);

      // 2 initiations: msg1 (USER), msg3 (TARGET after gap)
      expect(result.metrics.userInitiateRatio).toBe(0.5);
      expect(result.metrics.targetInitiateRatio).toBe(0.5);
    });

    it('should not count messages within 5 minutes as new topic', () => {
      const messages: Message[] = [
        makeMessage(1, SenderType.USER, '你好', 1000),
        makeMessage(2, SenderType.TARGET, '你好呀', 1060),
        // Gap of 4 minutes (240 seconds) < 300 seconds threshold
        makeMessage(3, SenderType.TARGET, '在干嘛', 1060 + 240),
      ];

      const result = analyzer.analyze(messages);

      // Only 1 initiation (first message)
      expect(result.metrics.userInitiateRatio).toBe(1);
      expect(result.metrics.targetInitiateRatio).toBe(0);
    });
  });

  describe('emoji frequency', () => {
    it('should detect Unicode emoji in messages', () => {
      const messages: Message[] = [
        makeMessage(1, SenderType.USER, '你好😊', 1000),
        makeMessage(2, SenderType.USER, '在干嘛', 1060),
        makeMessage(3, SenderType.TARGET, '看书呢🎉', 1120),
      ];

      const result = analyzer.analyze(messages);

      expect(result.metrics.userEmojiFrequency).toBe(0.5);  // 1/2
      expect(result.metrics.targetEmojiFrequency).toBe(1);   // 1/1
    });

    it('should detect Chinese emoji placeholders', () => {
      const messages: Message[] = [
        makeMessage(1, SenderType.USER, '哈哈[表情]', 1000),
        makeMessage(2, SenderType.TARGET, '好的[动画表情]', 1060),
      ];

      const result = analyzer.analyze(messages);

      expect(result.metrics.userEmojiFrequency).toBe(1);
      expect(result.metrics.targetEmojiFrequency).toBe(1);
    });

    it('should return 0 when no emoji present', () => {
      const messages: Message[] = [
        makeMessage(1, SenderType.USER, '你好', 1000),
        makeMessage(2, SenderType.TARGET, '你好呀', 1060),
      ];

      const result = analyzer.analyze(messages);

      expect(result.metrics.userEmojiFrequency).toBe(0);
      expect(result.metrics.targetEmojiFrequency).toBe(0);
    });
  });

  describe('single-side messages', () => {
    it('should set singleSideOnly when only user messages', () => {
      const messages: Message[] = [
        makeMessage(1, SenderType.USER, '你好', 1000),
        makeMessage(2, SenderType.USER, '在吗', 1060),
        makeMessage(3, SenderType.USER, '怎么不回我', 1120),
      ];

      const result = analyzer.analyze(messages);

      expect(result.singleSideOnly).toBe(true);
      expect(result.metrics.userMessageCount).toBe(3);
      expect(result.metrics.targetMessageCount).toBe(0);
      expect(result.metrics.targetAvgLength).toBe(0);
      expect(result.metrics.userInitiateRatio).toBe(1);
      expect(result.metrics.targetInitiateRatio).toBe(0);
      expect(result.portrait).toContain('缺少对方消息');
    });

    it('should set singleSideOnly when only target messages', () => {
      const messages: Message[] = [
        makeMessage(1, SenderType.TARGET, '你好', 1000),
        makeMessage(2, SenderType.TARGET, '在干嘛呢', 1060),
      ];

      const result = analyzer.analyze(messages);

      expect(result.singleSideOnly).toBe(true);
      expect(result.metrics.targetMessageCount).toBe(2);
      expect(result.metrics.userMessageCount).toBe(0);
      expect(result.metrics.userInitiateRatio).toBe(0);
      expect(result.metrics.targetInitiateRatio).toBe(1);
      expect(result.portrait).toContain('缺少你的消息');
    });
  });

  describe('portrait generation', () => {
    it('should generate portrait between 50-100 characters for dual-side', () => {
      const messages: Message[] = [
        makeMessage(1, SenderType.USER, '你好呀，今天天气真好', 1000),
        makeMessage(2, SenderType.TARGET, '是呀，出去走走吧😊', 1060),
        makeMessage(3, SenderType.USER, '好呀，去哪里', 1120),
        makeMessage(4, SenderType.TARGET, '去公园怎么样，听说花开了', 1180),
        makeMessage(5, SenderType.USER, '太好了，我们走吧', 1240),
        makeMessage(6, SenderType.TARGET, '好的，我准备一下😊', 1300),
      ];

      const result = analyzer.analyze(messages);

      expect(result.portrait.length).toBeGreaterThanOrEqual(50);
      expect(result.portrait.length).toBeLessThanOrEqual(100);
    });

    it('should generate portrait between 50-100 characters for single-side', () => {
      const messages: Message[] = [
        makeMessage(1, SenderType.USER, '你好呀', 1000),
        makeMessage(2, SenderType.USER, '在干嘛呢', 1060),
        makeMessage(3, SenderType.USER, '怎么不回我消息', 1120),
      ];

      const result = analyzer.analyze(messages);

      expect(result.portrait.length).toBeGreaterThanOrEqual(50);
      expect(result.portrait.length).toBeLessThanOrEqual(100);
    });
  });

  describe('metrics value ranges', () => {
    it('should have all ratio values between 0 and 1', () => {
      const messages: Message[] = [
        makeMessage(1, SenderType.USER, '你好😊', 1000),
        makeMessage(2, SenderType.TARGET, '你好呀', 1060),
        makeMessage(3, SenderType.USER, '在干嘛', 1120),
        makeMessage(4, SenderType.TARGET, '看书呢[表情]', 1180),
      ];

      const result = analyzer.analyze(messages);
      const m = result.metrics;

      expect(m.userInitiateRatio).toBeGreaterThanOrEqual(0);
      expect(m.userInitiateRatio).toBeLessThanOrEqual(1);
      expect(m.targetInitiateRatio).toBeGreaterThanOrEqual(0);
      expect(m.targetInitiateRatio).toBeLessThanOrEqual(1);
      expect(m.userEmojiFrequency).toBeGreaterThanOrEqual(0);
      expect(m.userEmojiFrequency).toBeLessThanOrEqual(1);
      expect(m.targetEmojiFrequency).toBeGreaterThanOrEqual(0);
      expect(m.targetEmojiFrequency).toBeLessThanOrEqual(1);
    });

    it('should have non-negative message counts and lengths', () => {
      const messages: Message[] = [
        makeMessage(1, SenderType.USER, '你好', 1000),
        makeMessage(2, SenderType.TARGET, '嗯', 1060),
      ];

      const result = analyzer.analyze(messages);
      const m = result.metrics;

      expect(m.userMessageCount).toBeGreaterThanOrEqual(0);
      expect(m.targetMessageCount).toBeGreaterThanOrEqual(0);
      expect(m.userAvgLength).toBeGreaterThanOrEqual(0);
      expect(m.targetAvgLength).toBeGreaterThanOrEqual(0);
    });

    it('should have initiate ratios summing to 1 for dual-side messages', () => {
      const messages: Message[] = [
        makeMessage(1, SenderType.USER, '你好', 1000),
        makeMessage(2, SenderType.TARGET, '你好呀', 1060),
        makeMessage(3, SenderType.TARGET, '对了你吃饭了吗', 1060 + 360),
        makeMessage(4, SenderType.USER, '还没呢', 1060 + 420),
      ];

      const result = analyzer.analyze(messages);

      expect(
        result.metrics.userInitiateRatio + result.metrics.targetInitiateRatio,
      ).toBeCloseTo(1, 2);
    });
  });
});
