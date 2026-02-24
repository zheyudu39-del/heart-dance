// 核心类型与接口定义

/** 消息发送者类型 */
export enum SenderType {
  USER = 'USER',
  TARGET = 'TARGET',
}

/** 结构化消息 */
export interface Message {
  id: number;
  sender: SenderType;
  content: string;
  timestamp: number;
  hasEmoji: boolean;
  hasQuestionMark: boolean;
  wordCount: number;
}

/** 五维度分数 (各维度 0-10) */
export interface DimensionScores {
  enthusiasm: number;   // 回复热情度，权重 30%
  initiative: number;   // 主动程度，权重 25%
  caring: number;       // 关心程度，权重 20%
  intimacy: number;     // 暧昧亲密程度，权重 15%
  positivity: number;   // 情绪积极度，权重 10%
}

/** 好感度等级 */
export enum FavorabilityLevel {
  VERY_COLD = 'VERY_COLD',             // 非常冷淡 (0-20%)
  NORMAL_FRIEND = 'NORMAL_FRIEND',     // 普通朋友 (21-40%)
  SLIGHT_INTEREST = 'SLIGHT_INTEREST', // 有点好感 (41-60%)
  OBVIOUS_LIKE = 'OBVIOUS_LIKE',       // 明显喜欢 (61-80%)
  DEEP_AMBIGUITY = 'DEEP_AMBIGUITY',   // 深度暧昧 (81-100%)
}

/** 聊天策略 */
export interface Strategy {
  summary: string;
  dos: string[];
  donts: string[];
}

/** 聊天风格指标 */
export interface StyleMetrics {
  userMessageCount: number;
  targetMessageCount: number;
  userAvgLength: number;
  targetAvgLength: number;
  userInitiateRatio: number;   // 用户发起话题比例 0-1
  targetInitiateRatio: number; // 对方发起话题比例 0-1
  userEmojiFrequency: number;  // 用户表情使用频率 0-1
  targetEmojiFrequency: number;// 对方表情使用频率 0-1
}

/** 聊天风格分析结果 */
export interface StyleAnalysis {
  metrics: StyleMetrics;
  portrait: string;  // 关系画像总结 50-100字
  singleSideOnly?: boolean; // 仅单方消息时为 true
}

/** 完整分析报告 */
export interface AnalysisReport {
  favorabilityPercentage: number;
  level: FavorabilityLevel;
  dimensionScores: DimensionScores;
  attitudeAnalysis: string;
  strategy: Strategy;
  suggestedReplies: string[];
  warning?: string;
  styleAnalysis?: StyleAnalysis;
}
