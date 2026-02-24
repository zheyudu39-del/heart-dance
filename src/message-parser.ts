import { Message, SenderType } from './types.js';
import { EmptyInputError, ParseError, InsufficientDataError } from './errors.js';

/**
 * 消息解析器 - 将原始聊天记录文本解析为结构化消息列表
 *
 * 支持格式: [用户] HH:mm 内容 / [对方] HH:mm 内容
 */
export class MessageParser {
  /** 匹配单条消息的正则: [用户/对方] HH:mm 内容 */
  private static readonly MESSAGE_PATTERN =
    /^\[(?<sender>用户|对方)\]\s+(?<hour>\d{1,2}):(?<minute>\d{2})\s+(?<content>.+)$/;

  /**
   * 解析原始聊天记录文本为结构化消息列表
   * @throws EmptyInputError 输入为空
   * @throws ParseError 格式不匹配
   * @throws InsufficientDataError 仅单方消息
   */
  parse(rawInput: string): Message[] {
    // 1. 空输入检查
    if (rawInput == null || rawInput.trim() === '') {
      throw new EmptyInputError();
    }

    // 2. 按行分割，过滤空行
    const lines = rawInput
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    if (lines.length === 0) {
      throw new EmptyInputError();
    }

    // 3. 逐行解析
    const messages: Message[] = [];
    for (const line of lines) {
      const match = MessageParser.MESSAGE_PATTERN.exec(line);
      if (!match || !match.groups) {
        throw new ParseError();
      }

      const { sender, hour, minute, content } = match.groups;
      const h = parseInt(hour, 10);
      const m = parseInt(minute, 10);

      // 验证时间范围
      if (h < 0 || h > 23 || m < 0 || m > 59) {
        throw new ParseError();
      }

      // 验证内容非空
      if (content.trim() === '') {
        throw new ParseError();
      }

      const timestamp = h * 3600 + m * 60; // 转换为自午夜起的秒数

      messages.push({
        id: 0, // 临时 id，排序后重新分配
        sender: sender === '用户' ? SenderType.USER : SenderType.TARGET,
        content: content,
        timestamp,
        wordCount: MessageParser.countWords(content),
        hasEmoji: MessageParser.detectEmoji(content),
        hasQuestionMark: MessageParser.detectQuestionMark(content),
      });
    }

    // 4. 按时间戳升序排列
    messages.sort((a, b) => a.timestamp - b.timestamp);

    // 5. 分配递增 id（从 1 开始）
    messages.forEach((msg, index) => {
      msg.id = index + 1;
    });

    // 6. 检查是否包含双方消息
    const hasSenderUser = messages.some((m) => m.sender === SenderType.USER);
    const hasSenderTarget = messages.some((m) => m.sender === SenderType.TARGET);

    if (!hasSenderUser || !hasSenderTarget) {
      throw new InsufficientDataError();
    }

    return messages;
  }

  /**
   * 计算字数 - 对中文按字符计数
   */
  static countWords(content: string): number {
    // 移除空白字符后计算字符数（适用于中文）
    return content.replace(/\s/g, '').length;
  }

  /**
   * 检测是否包含 emoji 表情符号
   * 覆盖常见 Unicode emoji 范围
   */
  static detectEmoji(content: string): boolean {
    const emojiPattern =
      /[\u{1F600}-\u{1F64F}]|[\u{1F300}-\u{1F5FF}]|[\u{1F680}-\u{1F6FF}]|[\u{1F1E0}-\u{1F1FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]|[\u{FE00}-\u{FE0F}]|[\u{1F900}-\u{1F9FF}]|[\u{1FA00}-\u{1FA6F}]|[\u{1FA70}-\u{1FAFF}]|[\u{200D}]|[\u{20E3}]|[\u{E0020}-\u{E007F}]/u;
    return emojiPattern.test(content);
  }

  /**
   * 检测是否包含问号（中文问号 ？ 或英文问号 ?）
   */
  static detectQuestionMark(content: string): boolean {
    return content.includes('?') || content.includes('？');
  }
}
