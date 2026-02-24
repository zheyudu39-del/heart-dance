import { describe, it, expect } from 'vitest';
import { MessageParser } from '../message-parser.js';
import { SenderType } from '../types.js';
import { EmptyInputError, ParseError, InsufficientDataError } from '../errors.js';

describe('MessageParser', () => {
  const parser = new MessageParser();

  describe('parse() - 基本解析功能', () => {
    it('should parse a basic two-party conversation', () => {
      const input = `[用户] 14:00 你在干嘛呀
[对方] 14:02 在看电影呢`;

      const messages = parser.parse(input);

      expect(messages).toHaveLength(2);
      expect(messages[0].sender).toBe(SenderType.USER);
      expect(messages[0].content).toBe('你在干嘛呀');
      expect(messages[0].timestamp).toBe(14 * 3600);
      expect(messages[0].id).toBe(1);

      expect(messages[1].sender).toBe(SenderType.TARGET);
      expect(messages[1].content).toBe('在看电影呢');
      expect(messages[1].timestamp).toBe(14 * 3600 + 2 * 60);
      expect(messages[1].id).toBe(2);
    });

    it('should sort messages by timestamp ascending', () => {
      const input = `[对方] 15:00 后面的消息
[用户] 14:00 前面的消息`;

      const messages = parser.parse(input);

      expect(messages[0].timestamp).toBeLessThan(messages[1].timestamp);
      expect(messages[0].content).toBe('前面的消息');
      expect(messages[1].content).toBe('后面的消息');
    });

    it('should assign incremental ids starting from 1 after sorting', () => {
      const input = `[对方] 16:00 第三条
[用户] 14:00 第一条
[对方] 15:00 第二条`;

      const messages = parser.parse(input);

      expect(messages[0].id).toBe(1);
      expect(messages[1].id).toBe(2);
      expect(messages[2].id).toBe(3);
    });

    it('should handle leading/trailing whitespace in input', () => {
      const input = `
        [用户] 09:00 早上好
        [对方] 09:05 早啊
      `;

      const messages = parser.parse(input);
      expect(messages).toHaveLength(2);
    });
  });

  describe('parse() - 属性提取', () => {
    it('should calculate wordCount as character count for Chinese text', () => {
      const input = `[用户] 10:00 你好
[对方] 10:01 你好呀朋友`;

      const messages = parser.parse(input);
      expect(messages[0].wordCount).toBe(2); // 你好
      expect(messages[1].wordCount).toBe(5); // 你好呀朋友
    });

    it('should detect emoji in messages', () => {
      const input = `[用户] 10:00 你好😊
[对方] 10:01 你好`;

      const messages = parser.parse(input);
      expect(messages[0].hasEmoji).toBe(true);
      expect(messages[1].hasEmoji).toBe(false);
    });

    it('should detect Chinese question mark', () => {
      const input = `[用户] 10:00 你在干嘛？
[对方] 10:01 在看书`;

      const messages = parser.parse(input);
      expect(messages[0].hasQuestionMark).toBe(true);
      expect(messages[1].hasQuestionMark).toBe(false);
    });

    it('should detect English question mark', () => {
      const input = `[用户] 10:00 what?
[对方] 10:01 nothing`;

      const messages = parser.parse(input);
      expect(messages[0].hasQuestionMark).toBe(true);
      expect(messages[1].hasQuestionMark).toBe(false);
    });

    it('should convert HH:mm to seconds since midnight', () => {
      const input = `[用户] 00:00 午夜
[对方] 23:59 深夜`;

      const messages = parser.parse(input);
      expect(messages[0].timestamp).toBe(0);
      expect(messages[1].timestamp).toBe(23 * 3600 + 59 * 60);
    });

    it('should correctly identify USER and TARGET senders', () => {
      const input = `[用户] 10:00 我是用户
[对方] 10:01 我是对方`;

      const messages = parser.parse(input);
      expect(messages[0].sender).toBe(SenderType.USER);
      expect(messages[1].sender).toBe(SenderType.TARGET);
    });
  });

  describe('parse() - 错误处理', () => {
    it('should throw EmptyInputError for empty string', () => {
      expect(() => parser.parse('')).toThrow(EmptyInputError);
    });

    it('should throw EmptyInputError for whitespace-only string', () => {
      expect(() => parser.parse('   \n  \n  ')).toThrow(EmptyInputError);
    });

    it('should throw EmptyInputError for null input', () => {
      expect(() => parser.parse(null as unknown as string)).toThrow(EmptyInputError);
    });

    it('should throw EmptyInputError for undefined input', () => {
      expect(() => parser.parse(undefined as unknown as string)).toThrow(EmptyInputError);
    });

    it('should throw ParseError for invalid format', () => {
      expect(() => parser.parse('这不是有效的聊天记录格式')).toThrow(ParseError);
    });

    it('should throw ParseError for missing timestamp', () => {
      expect(() => parser.parse('[用户] 你好')).toThrow(ParseError);
    });

    it('should throw ParseError for invalid time values', () => {
      expect(() =>
        parser.parse('[用户] 25:00 你好\n[对方] 10:00 嗯')
      ).toThrow(ParseError);
    });

    it('should throw InsufficientDataError for only USER messages', () => {
      expect(() =>
        parser.parse('[用户] 10:00 你好\n[用户] 10:01 在吗')
      ).toThrow(InsufficientDataError);
    });

    it('should throw InsufficientDataError for only TARGET messages', () => {
      expect(() =>
        parser.parse('[对方] 10:00 你好\n[对方] 10:01 在吗')
      ).toThrow(InsufficientDataError);
    });
  });

  describe('static helpers', () => {
    it('countWords should count characters excluding whitespace', () => {
      expect(MessageParser.countWords('你好世界')).toBe(4);
      expect(MessageParser.countWords('hello world')).toBe(10);
      expect(MessageParser.countWords('你好 世界')).toBe(4);
    });

    it('detectEmoji should detect various emoji ranges', () => {
      expect(MessageParser.detectEmoji('😊')).toBe(true);
      expect(MessageParser.detectEmoji('🎉')).toBe(true);
      expect(MessageParser.detectEmoji('❤')).toBe(true);
      expect(MessageParser.detectEmoji('普通文本')).toBe(false);
    });

    it('detectQuestionMark should detect both ? and ？', () => {
      expect(MessageParser.detectQuestionMark('你好吗？')).toBe(true);
      expect(MessageParser.detectQuestionMark('really?')).toBe(true);
      expect(MessageParser.detectQuestionMark('你好')).toBe(false);
    });
  });
});
