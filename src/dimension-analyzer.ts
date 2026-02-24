import { Message, SenderType, DimensionScores } from './types.js';

/** 回复对：用户发送消息后对方的回复 */
interface ReplyPair {
  original: Message;
  reply: Message;
}

/**
 * 维度分析引擎 - 对结构化消息进行五个维度的独立分析
 */
export class DimensionAnalyzer {
  /**
   * 聚合五个维度分析结果，返回 DimensionScores
   */
  analyze(messages: Message[]): DimensionScores {
    return {
      enthusiasm: this.clamp(this.analyzeEnthusiasm(messages)),
      initiative: this.clamp(this.analyzeInitiative(messages)),
      caring: this.clamp(this.analyzeCaring(messages)),
      intimacy: this.clamp(this.analyzeIntimacy(messages)),
      positivity: this.clamp(this.analyzePositivity(messages)),
    };
  }

  /**
   * 回复热情度分析 (0-10)
   * 子分数: wordScore(3) + speedScore(3) + toneScore(2) + exclamationScore(2)
   */
  analyzeEnthusiasm(messages: Message[]): number {
    const targetMessages = messages.filter((m) => m.sender === SenderType.TARGET);
    if (targetMessages.length === 0) return 0;

    // 指标1: 平均回复字数 (满分3)
    const totalWords = targetMessages.reduce((sum, m) => sum + m.wordCount, 0);
    const avgWords = totalWords / targetMessages.length;
    const wordScore = Math.min(avgWords / 20, 1.0) * 3.0;

    // 指标2: 回复速度与一致性 (满分3)
    const replyPairs = this.findReplyPairs(messages);
    let speedScore: number;

    if (replyPairs.length > 0) {
      const intervals = replyPairs.map((p) => p.reply.timestamp - p.original.timestamp);
      const totalInterval = intervals.reduce((sum, i) => sum + i, 0);
      const avgInterval = totalInterval / intervals.length;

      // 子指标2a: 平均回复速度 (满分1.5)
      const rawSpeedScore = Math.max(0, 1.0 - avgInterval / 7200) * 1.5;

      // 子指标2b: 回复时间一致性 (满分1.5)
      let consistencyScore: number;
      if (intervals.length > 1 && avgInterval > 0) {
        const variance =
          intervals.reduce((sum, i) => sum + (i - avgInterval) ** 2, 0) / intervals.length;
        const stdDev = Math.sqrt(variance);
        const coeffOfVariation = stdDev / avgInterval;
        consistencyScore = Math.max(0, 1.0 - coeffOfVariation / 1.0) * 1.5;
      } else {
        // Single reply pair or zero avg interval: perfect consistency
        consistencyScore = 1.5;
      }

      speedScore = rawSpeedScore + consistencyScore;
    } else {
      speedScore = 1.5;
    }

    // 指标3: 语气词和表情使用频率 (满分2)
    const emojiCount = targetMessages.filter((m) => m.hasEmoji).length;
    const emojiRatio = emojiCount / targetMessages.length;
    const toneScore = Math.min(emojiRatio / 0.5, 1.0) * 2.0;

    // 指标4: 感叹号使用频率 (满分2)
    const exclamationCount = targetMessages.reduce((sum, m) => {
      return sum + (m.content.match(/[!！]/g) || []).length;
    }, 0);
    const exclamationRatio = exclamationCount / targetMessages.length;
    const exclamationScore = Math.min(exclamationRatio / 0.3, 1.0) * 2.0;

    return wordScore + speedScore + toneScore + exclamationScore;
  }

  /**
   * 主动程度分析 (0-10)
   * 子分数: initiateScore(3) + balanceScore(1) + questionScore(3) + consecutiveScore(3)
   */
  analyzeInitiative(messages: Message[]): number {
    const targetMessages = messages.filter((m) => m.sender === SenderType.TARGET);
    if (targetMessages.length === 0) return 0;

    // 指标1: 主动发起对话的比例 (满分3)
    const conversations = this.splitIntoConversations(messages);
    let initiatedByTarget = 0;
    for (const conv of conversations) {
      if (conv[0].sender === SenderType.TARGET) {
        initiatedByTarget++;
      }
    }
    const initiateRatio = conversations.length > 0 ? initiatedByTarget / conversations.length : 0;
    const initiateScore = initiateRatio * 3.0;

    // 指标2: 发起对话的平衡度 (满分1)
    let balanceScore = 0;
    if (conversations.length > 0) {
      const initiatedByUser = conversations.length - initiatedByTarget;
      const balanceRatio =
        Math.min(initiatedByTarget, initiatedByUser) /
        Math.max(initiatedByTarget, initiatedByUser, 1);
      balanceScore = balanceRatio * 1.0;
    }

    // 指标3: 提问比例 (满分3)
    const questionCount = targetMessages.filter((m) => m.hasQuestionMark).length;
    const questionRatio = questionCount / targetMessages.length;
    const questionScore = Math.min(questionRatio / 0.4, 1.0) * 3.0;

    // 指标4: 连续发送多条消息的频率 (满分3)
    const consecutiveCount = this.countConsecutiveMessages(messages, SenderType.TARGET);
    const consecutiveRatio = consecutiveCount / targetMessages.length;
    const consecutiveScore = Math.min(consecutiveRatio / 0.3, 1.0) * 3.0;

    return initiateScore + balanceScore + questionScore + consecutiveScore;
  }

  /**
   * 关心程度分析 (0-10)
   * 子分数: keywordScore(4) + followUpScore(3) + callbackScore(3)
   */
  analyzeCaring(messages: Message[]): number {
    const targetMessages = messages.filter((m) => m.sender === SenderType.TARGET);
    if (targetMessages.length === 0) return 0;

    const caringKeywords = [
      '吃了吗', '注意身体', '早点休息', '天气', '小心',
      '别熬夜', '多喝水', '照顾好自己', '怎么了', '还好吗',
      '没事吧', '好点了吗', '累不累', '辛苦了', '加油',
    ];

    // 指标1: 关心类词汇出现频率 (满分4)
    let caringCount = 0;
    for (const msg of targetMessages) {
      if (caringKeywords.some((kw) => msg.content.includes(kw))) {
        caringCount++;
      }
    }
    const caringRatio = caringCount / targetMessages.length;
    const keywordScore = Math.min(caringRatio / 0.2, 1.0) * 4.0;

    // 指标2: 追问行为 (满分3)
    const followUpCount = this.countFollowUpQuestions(messages);
    const followUpRatio = followUpCount / targetMessages.length;
    const followUpScore = Math.min(followUpRatio / 0.15, 1.0) * 3.0;

    // 指标3: 话题回溯 (满分3)
    const callbackCount = this.countTopicCallbacks(messages);
    const callbackScore = Math.min(callbackCount / 3.0, 1.0) * 3.0;

    return keywordScore + followUpScore + callbackScore;
  }

  /**
   * 暧昧亲密程度分析 (0-10)
   * 子分数: termScore(4) + nicknameScore(3) + futureScore(3)
   */
  analyzeIntimacy(messages: Message[]): number {
    const targetMessages = messages.filter((m) => m.sender === SenderType.TARGET);
    if (targetMessages.length === 0) return 0;

    const intimateTerms = [
      '亲', '宝', '亲爱的', '小可爱', '笨蛋',
      '傻瓜', '想你', '想见你', '抱抱', '么么',
    ];

    // 指标1: 亲密称呼使用频率 (满分4)
    let intimateCount = 0;
    for (const msg of targetMessages) {
      if (intimateTerms.some((term) => msg.content.includes(term))) {
        intimateCount++;
      }
    }
    const intimateRatio = intimateCount / targetMessages.length;
    const termScore = Math.min(intimateRatio / 0.15, 1.0) * 4.0;

    // 指标2: 专属昵称使用 (满分3)
    const hasNickname = this.detectExclusiveNickname(targetMessages);
    const nicknameScore = hasNickname ? 3.0 : 0.0;

    // 指标3: 未来导向关键词 (满分3)
    const futureKeywords = ['以后', '下次', '一起', '我们', '将来'];
    let futureCount = 0;
    for (const msg of targetMessages) {
      if (futureKeywords.some((kw) => msg.content.includes(kw))) {
        futureCount++;
      }
    }
    const futureRatio = futureCount / targetMessages.length;
    const futureScore = Math.min(futureRatio / 0.1, 1.0) * 3.0;

    return termScore + nicknameScore + futureScore;
  }

  /**
   * 情绪积极度分析 (0-10)
   * 子分数: positiveScore(4) + negativeScore(3) + emojiScore(3)
   */
  analyzePositivity(messages: Message[]): number {
    const targetMessages = messages.filter((m) => m.sender === SenderType.TARGET);
    if (targetMessages.length === 0) return 0;

    const positiveKeywords = [
      '哈哈', '开心', '喜欢', '好的', '没问题',
      '太好了', '棒', '赞', '可以', '好呀', '嗯嗯',
    ];
    const negativeKeywords = ['算了', '随便', '无所谓', '哦', '好吧', '再说'];

    // 指标1: 正面情绪词频率 (满分4)
    let positiveCount = 0;
    for (const msg of targetMessages) {
      if (positiveKeywords.some((kw) => msg.content.includes(kw))) {
        positiveCount++;
      }
    }
    const positiveRatio = positiveCount / targetMessages.length;
    const positiveScore = Math.min(positiveRatio / 0.4, 1.0) * 4.0;

    // 指标2: 负面/敷衍词频率 - 反向评分 (满分3)
    // IMPORTANT: "嗯" should only match standalone "嗯" not "嗯嗯"
    let negativeCount = 0;
    for (const msg of targetMessages) {
      const hasNegativeKeyword = negativeKeywords.some((kw) => msg.content.includes(kw));
      // Check standalone "嗯": match "嗯" that is NOT part of "嗯嗯"
      const hasStandaloneEn = this.hasStandaloneEn(msg.content);
      if (hasNegativeKeyword || hasStandaloneEn) {
        negativeCount++;
      }
    }
    const negativeRatio = negativeCount / targetMessages.length;
    const negativeScore = (1.0 - Math.min(negativeRatio / 0.3, 1.0)) * 3.0;

    // 指标3: 积极表情符号 (满分3)
    const positiveEmojiCount = this.countPositiveEmojis(targetMessages);
    const positiveEmojiRatio = positiveEmojiCount / targetMessages.length;
    const emojiScore = Math.min(positiveEmojiRatio / 0.3, 1.0) * 3.0;

    return positiveScore + negativeScore + emojiScore;
  }

  // ==================== Helper Methods ====================

  /** Clamp a score to [0, 10] */
  private clamp(score: number): number {
    return Math.max(0, Math.min(10, score));
  }

  /**
   * 查找回复对: USER 发送消息后 TARGET 紧随其后回复
   */
  findReplyPairs(messages: Message[]): ReplyPair[] {
    const pairs: ReplyPair[] = [];
    for (let i = 0; i < messages.length - 1; i++) {
      if (messages[i].sender === SenderType.USER && messages[i + 1].sender === SenderType.TARGET) {
        pairs.push({ original: messages[i], reply: messages[i + 1] });
      }
    }
    return pairs;
  }

  /**
   * 将消息按30分钟静默阈值分割为对话段
   */
  splitIntoConversations(messages: Message[], threshold = 1800): Message[][] {
    if (messages.length === 0) return [];

    const conversations: Message[][] = [[messages[0]]];
    for (let i = 1; i < messages.length; i++) {
      const gap = messages[i].timestamp - messages[i - 1].timestamp;
      if (gap >= threshold) {
        conversations.push([messages[i]]);
      } else {
        conversations[conversations.length - 1].push(messages[i]);
      }
    }
    return conversations;
  }

  /**
   * 统计连续发送多条消息的数量
   * 计算 TARGET 连续发送 2+ 条消息中的消息数
   */
  countConsecutiveMessages(messages: Message[], senderType: SenderType): number {
    let count = 0;
    let streak = 0;

    for (const msg of messages) {
      if (msg.sender === senderType) {
        streak++;
      } else {
        if (streak >= 2) {
          count += streak;
        }
        streak = 0;
      }
    }
    // Handle trailing streak
    if (streak >= 2) {
      count += streak;
    }
    return count;
  }

  /**
   * 统计追问行为: TARGET 在 USER 分享后紧接着提问
   * (TARGET msg with ? following a USER msg)
   */
  countFollowUpQuestions(messages: Message[]): number {
    let count = 0;
    for (let i = 1; i < messages.length; i++) {
      if (
        messages[i - 1].sender === SenderType.USER &&
        messages[i].sender === SenderType.TARGET &&
        messages[i].hasQuestionMark
      ) {
        count++;
      }
    }
    return count;
  }

  /**
   * 统计话题回溯: TARGET 引用之前 USER 消息中的关键词
   * 简化实现: 检查 TARGET 消息是否包含之前 USER 消息中 5+ 字符的词
   */
  countTopicCallbacks(messages: Message[]): number {
    let count = 0;
    const userKeywords: Set<string> = new Set();

    for (const msg of messages) {
      if (msg.sender === SenderType.USER) {
        // Extract words/segments of 5+ characters from user messages
        const words = this.extractLongWords(msg.content);
        for (const w of words) {
          userKeywords.add(w);
        }
      } else if (msg.sender === SenderType.TARGET && userKeywords.size > 0) {
        // Check if target message references any earlier user keywords
        for (const kw of userKeywords) {
          if (msg.content.includes(kw)) {
            count++;
            break;
          }
        }
      }
    }
    return count;
  }

  /**
   * 从文本中提取 5+ 字符的连续片段
   * For Chinese text, we extract substrings of length >= 5
   */
  private extractLongWords(content: string): string[] {
    const words: string[] = [];
    // Split by common delimiters and whitespace
    const segments = content.split(/[\s,，。！!？?、；;：:]+/).filter((s) => s.length >= 5);
    words.push(...segments);
    return words;
  }

  /**
   * 检测专属昵称: 检查 TARGET 是否使用 "小X", "X哥", "X姐", "XX宝贝" 等模式
   */
  detectExclusiveNickname(targetMessages: Message[]): boolean {
    const nicknamePatterns = [
      /小\S/,       // 小X
      /\S哥/,       // X哥
      /\S姐/,       // X姐
      /\S{1,2}宝贝/, // XX宝贝
    ];

    for (const msg of targetMessages) {
      for (const pattern of nicknamePatterns) {
        if (pattern.test(msg.content)) {
          return true;
        }
      }
    }
    return false;
  }

  /**
   * 检测独立的 "嗯" (不是 "嗯嗯" 的一部分)
   */
  private hasStandaloneEn(content: string): boolean {
    // Replace all "嗯嗯" first, then check if standalone "嗯" remains
    const withoutDouble = content.replace(/嗯嗯/g, '');
    return withoutDouble.includes('嗯');
  }

  /**
   * 统计包含积极表情符号的消息数
   */
  countPositiveEmojis(targetMessages: Message[]): number {
    const positiveEmojiPattern =
      /[\u{1F600}-\u{1F606}]|[\u{1F609}-\u{1F60D}]|[\u{1F618}]|[\u{1F617}]|[\u{1F619}]|[\u{1F61A}]|[\u{1F970}]|[\u{1F60E}]|[\u{1F60F}]|[\u{1F929}]|[\u{1F973}]|[\u{2764}]|[\u{1F495}]|[\u{1F496}]|[\u{1F497}]|[\u{1F498}]|[\u{1F499}]|[\u{1F49A}]|[\u{1F49B}]|[\u{1F49C}]|[\u{1F49D}]|[\u{1F49E}]|[\u{1F49F}]|[\u{2665}]|[\u{1F389}]|[\u{1F38A}]|[\u{1F44D}]|[\u{1F44F}]|[\u{1F64F}]|[\u{2B50}]|[\u{1F31F}]|[\u{1F525}]|[\u{1F4AA}]/u;

    let count = 0;
    for (const msg of targetMessages) {
      if (positiveEmojiPattern.test(msg.content)) {
        count++;
      }
    }
    return count;
  }
}
