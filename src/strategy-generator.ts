import { FavorabilityLevel, DimensionScores, Strategy, Message } from './types.js';

/** 策略生成器 - 根据好感度等级和维度分数生成聊天策略和推荐话术 */
export class StrategyGenerator {
  /** 根据好感度等级和维度分数生成聊天策略 */
  generateStrategy(level: FavorabilityLevel, scores: DimensionScores): Strategy {
    const strategy = this.getBaseStrategy(level);

    // 找到最薄弱维度并追加针对性建议
    const weakest = this.findWeakestDimension(scores);
    const advice = this.getDimensionAdvice(weakest);
    strategy.dos.push(advice);

    return strategy;
  }

  /** 根据好感度等级和消息上下文生成推荐回复话术 */
  generateSuggestedReplies(level: FavorabilityLevel, _context: Message[]): string[] {
    const repliesMap: Record<FavorabilityLevel, string[]> = {
      [FavorabilityLevel.VERY_COLD]: [
        '今天看到个挺有意思的事，跟你说说',
        '我先去忙一会儿，晚点再聊',
        '你平时下课都喜欢做什么？',
      ],
      [FavorabilityLevel.NORMAL_FRIEND]: [
        '原来你也喜欢这个，好巧',
        '你最近在忙什么呀？',
        '感觉你还挺会聊天的',
      ],
      [FavorabilityLevel.SLIGHT_INTEREST]: [
        '跟你聊天还挺舒服的',
        '你这么说我都有点不好意思了',
        '想不到你还懂这个，有点厉害',
      ],
      [FavorabilityLevel.OBVIOUS_LIKE]: [
        '好像慢慢习惯每天跟你聊天了',
        '你对别人也这么耐心吗？',
        '跟你聊天时间过得好快',
      ],
      [FavorabilityLevel.DEEP_AMBIGUITY]: [
        '我发现我好像真的有点喜欢你',
        '有空的话，一起出来走走吧',
        '你是不是也对我有点感觉？',
      ],
    };

    return repliesMap[level];
  }

  private getBaseStrategy(level: FavorabilityLevel): Strategy {
    switch (level) {
      case FavorabilityLevel.VERY_COLD:
        return {
          summary: '对方态度冷淡，建议降低聊天频率，寻找共同话题突破口',
          dos: ['寻找共同兴趣话题', '发送有趣的内容引起注意', '保持轻松不施压'],
          donts: ['频繁发消息', '追问对方为什么不回复', '表达过多情感'],
        };
      case FavorabilityLevel.NORMAL_FRIEND:
        return {
          summary: '处于普通朋友阶段，可以适当增加互动深度',
          dos: ['分享日常生活', '适当关心对方', '找机会线下见面'],
          donts: ['过于热情', '突然表白', '过度解读对方行为'],
        };
      case FavorabilityLevel.SLIGHT_INTEREST:
        return {
          summary: '对方有一定好感，可以适度升温关系',
          dos: ['增加聊天频率', '分享更私人的话题', '适当展示关心'],
          donts: ['操之过急', '忽冷忽热', '过于被动等待'],
        };
      case FavorabilityLevel.OBVIOUS_LIKE:
        return {
          summary: '对方明显有好感，可以更直接地表达心意',
          dos: ['大胆约见面', '表达自己的感受', '制造专属回忆'],
          donts: ['犹豫不决', '故意冷落', '和其他人暧昧'],
        };
      case FavorabilityLevel.DEEP_AMBIGUITY:
        return {
          summary: '关系已经很亲密，建议明确关系方向',
          dos: ['坦诚沟通感情', '规划未来', '正式确认关系'],
          donts: ['继续暧昧不明确', '回避关系话题', '让对方感到不安'],
        };
    }
  }

  private findWeakestDimension(scores: DimensionScores): keyof DimensionScores {
    const dimensions: (keyof DimensionScores)[] = [
      'enthusiasm', 'initiative', 'caring', 'intimacy', 'positivity',
    ];

    let weakest = dimensions[0];
    let lowestScore = scores[weakest];

    for (const dim of dimensions) {
      if (scores[dim] < lowestScore) {
        lowestScore = scores[dim];
        weakest = dim;
      }
    }

    return weakest;
  }

  private getDimensionAdvice(dimension: keyof DimensionScores): string {
    const adviceMap: Record<keyof DimensionScores, string> = {
      enthusiasm: '尝试发送更有趣的内容来激发对方的回复热情',
      initiative: '给对方更多主动发起话题的空间',
      caring: '多关心对方的日常生活和情绪状态',
      intimacy: '适当增加亲密互动，拉近心理距离',
      positivity: '保持积极乐观的聊天氛围',
    };

    return adviceMap[dimension];
  }
}
