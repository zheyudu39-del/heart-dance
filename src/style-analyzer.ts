import { Message, SenderType, StyleMetrics, StyleAnalysis } from './types.js';

/**
 * 话题发起检测的时间间隔阈值（秒）
 * 超过 5 分钟视为新话题
 */
const TOPIC_GAP_SECONDS = 5 * 60;

/**
 * Emoji 检测正则 — 覆盖 Unicode emoji 范围和中文表情占位符
 */
const EMOJI_PATTERN =
  /[\u{1F600}-\u{1F64F}]|[\u{1F300}-\u{1F5FF}]|[\u{1F680}-\u{1F6FF}]|[\u{1F1E0}-\u{1F1FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]|[\u{FE00}-\u{FE0F}]|[\u{1F900}-\u{1F9FF}]|[\u{1FA00}-\u{1FA6F}]|[\u{1FA70}-\u{1FAFF}]|[\u{200D}]|[\u{20E3}]|[\u{E0020}-\u{E007F}]|\[表情\]|\[动画表情\]/u;

/**
 * 本地风格分析引擎
 *
 * 从解析后的消息列表中提取双方沟通风格指标，并生成关系画像。
 */
export class StyleAnalyzer {
  /**
   * 分析消息列表，返回风格分析结果
   */
  analyze(messages: Message[]): StyleAnalysis {
    const userMessages = messages.filter((m) => m.sender === SenderType.USER);
    const targetMessages = messages.filter((m) => m.sender === SenderType.TARGET);

    const singleSideOnly = userMessages.length === 0 || targetMessages.length === 0;

    const metrics = this.computeMetrics(messages, userMessages, targetMessages, singleSideOnly);
    const portrait = this.generatePortrait(metrics, singleSideOnly);

    const result: StyleAnalysis = { metrics, portrait };
    if (singleSideOnly) {
      result.singleSideOnly = true;
    }
    return result;
  }

  /**
   * 计算风格指标
   */
  private computeMetrics(
    allMessages: Message[],
    userMessages: Message[],
    targetMessages: Message[],
    singleSideOnly: boolean,
  ): StyleMetrics {
    const userMessageCount = userMessages.length;
    const targetMessageCount = targetMessages.length;

    const userAvgLength = this.avgLength(userMessages);
    const targetAvgLength = this.avgLength(targetMessages);

    const { userInitiateRatio, targetInitiateRatio } = singleSideOnly
      ? this.singleSideInitiateRatios(userMessageCount, targetMessageCount)
      : this.computeInitiateRatios(allMessages);

    const userEmojiFrequency = this.emojiFrequency(userMessages);
    const targetEmojiFrequency = this.emojiFrequency(targetMessages);

    return {
      userMessageCount,
      targetMessageCount,
      userAvgLength,
      targetAvgLength,
      userInitiateRatio,
      targetInitiateRatio,
      userEmojiFrequency,
      targetEmojiFrequency,
    };
  }

  /**
   * 计算消息平均长度（字符数）
   */
  private avgLength(messages: Message[]): number {
    if (messages.length === 0) return 0;
    const total = messages.reduce((sum, m) => sum + m.wordCount, 0);
    return Math.round((total / messages.length) * 100) / 100;
  }

  /**
   * 检测消息是否包含 emoji
   */
  private hasEmoji(content: string): boolean {
    return EMOJI_PATTERN.test(content);
  }

  /**
   * 计算表情使用频率（含 emoji 的消息数 / 总消息数）
   */
  private emojiFrequency(messages: Message[]): number {
    if (messages.length === 0) return 0;
    const emojiCount = messages.filter((m) => this.hasEmoji(m.content)).length;
    return Math.round((emojiCount / messages.length) * 100) / 100;
  }

  /**
   * 计算话题发起比例
   *
   * 规则：第一条消息视为发起话题；之后若与前一条消息间隔 > 5 分钟，也视为发起话题。
   */
  private computeInitiateRatios(messages: Message[]): {
    userInitiateRatio: number;
    targetInitiateRatio: number;
  } {
    if (messages.length === 0) {
      return { userInitiateRatio: 0, targetInitiateRatio: 0 };
    }

    let userInitiations = 0;
    let targetInitiations = 0;

    for (let i = 0; i < messages.length; i++) {
      const isInitiation =
        i === 0 || messages[i].timestamp - messages[i - 1].timestamp > TOPIC_GAP_SECONDS;

      if (isInitiation) {
        if (messages[i].sender === SenderType.USER) {
          userInitiations++;
        } else {
          targetInitiations++;
        }
      }
    }

    const total = userInitiations + targetInitiations;
    if (total === 0) {
      return { userInitiateRatio: 0, targetInitiateRatio: 0 };
    }

    return {
      userInitiateRatio: Math.round((userInitiations / total) * 100) / 100,
      targetInitiateRatio: Math.round((targetInitiations / total) * 100) / 100,
    };
  }

  /**
   * 单方消息时的话题发起比例
   */
  private singleSideInitiateRatios(
    userCount: number,
    targetCount: number,
  ): { userInitiateRatio: number; targetInitiateRatio: number } {
    if (userCount > 0 && targetCount === 0) {
      return { userInitiateRatio: 1, targetInitiateRatio: 0 };
    }
    if (targetCount > 0 && userCount === 0) {
      return { userInitiateRatio: 0, targetInitiateRatio: 1 };
    }
    return { userInitiateRatio: 0, targetInitiateRatio: 0 };
  }

  /**
   * 生成关系画像（50-100 字）
   */
  private generatePortrait(metrics: StyleMetrics, singleSideOnly: boolean): string {
    if (singleSideOnly) {
      return this.generateSingleSidePortrait(metrics);
    }
    return this.generateDualSidePortrait(metrics);
  }

  /**
   * 单方消息时的画像
   */
  private generateSingleSidePortrait(metrics: StyleMetrics): string {
    if (metrics.userMessageCount > 0) {
      const emojiNote = metrics.userEmojiFrequency > 0.3 ? '表情使用较多，' : '';
      return `当前仅包含你的消息记录，${emojiNote}平均每条消息${metrics.userAvgLength}字。缺少对方消息，无法生成完整风格对比，建议补充双方对话后重新分析。`;
    }
    const emojiNote = metrics.targetEmojiFrequency > 0.3 ? '表情使用较多，' : '';
    return `当前仅包含对方的消息记录，${emojiNote}平均每条消息${metrics.targetAvgLength}字。缺少你的消息，无法生成完整风格对比，建议补充双方对话后重新分析。`;
  }

  /**
   * 双方消息时的画像
   */
  private generateDualSidePortrait(metrics: StyleMetrics): string {
    const parts: string[] = [];

    // 消息数量对比
    const ratio = metrics.userMessageCount / (metrics.userMessageCount + metrics.targetMessageCount);
    if (ratio > 0.6) {
      parts.push('你发送的消息明显多于对方');
    } else if (ratio < 0.4) {
      parts.push('对方发送的消息多于你');
    } else {
      parts.push('你们的消息数量比较均衡');
    }

    // 话题发起
    if (metrics.userInitiateRatio > 0.7) {
      parts.push('你更常主动发起话题');
    } else if (metrics.targetInitiateRatio > 0.7) {
      parts.push('对方更常主动开启话题');
    } else {
      parts.push('双方都会主动发起话题');
    }

    // 回复长度
    if (metrics.targetAvgLength > metrics.userAvgLength * 1.5) {
      parts.push('对方回复较为详细');
    } else if (metrics.userAvgLength > metrics.targetAvgLength * 1.5) {
      parts.push('你的消息更加详细');
    }

    // 表情使用
    const avgEmoji = (metrics.userEmojiFrequency + metrics.targetEmojiFrequency) / 2;
    if (avgEmoji > 0.3) {
      parts.push('表情使用频繁，聊天氛围轻松愉快');
    } else if (avgEmoji > 0.1) {
      parts.push('偶尔使用表情，互动自然');
    } else {
      parts.push('表情使用较少，对话风格偏正式');
    }

    let portrait = parts.join('，') + '。';

    // 确保 50-100 字范围
    portrait = this.adjustPortraitLength(portrait);

    return portrait;
  }

  /**
   * 调整画像长度到 50-100 字符范围
   */
  private adjustPortraitLength(portrait: string): string {
    if (portrait.length >= 50 && portrait.length <= 100) {
      return portrait;
    }

    if (portrait.length < 50) {
      // 补充描述以达到最小长度
      const padding = '整体来看，你们的互动模式各有特点，关系发展值得持续关注。';
      portrait = portrait.slice(0, -1) + '，' + padding;
      if (portrait.length > 100) {
        portrait = portrait.slice(0, 99) + '。';
      }
    }

    if (portrait.length > 100) {
      portrait = portrait.slice(0, 99) + '。';
    }

    return portrait;
  }
}
