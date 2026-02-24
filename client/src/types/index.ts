// 前端类型定义
// 与核心引擎 src/types.ts 保持一致（前后端解耦，不直接 import）

/** 好感度等级 */
export enum FavorabilityLevel {
  VERY_COLD = 'VERY_COLD',
  NORMAL_FRIEND = 'NORMAL_FRIEND',
  SLIGHT_INTEREST = 'SLIGHT_INTEREST',
  OBVIOUS_LIKE = 'OBVIOUS_LIKE',
  DEEP_AMBIGUITY = 'DEEP_AMBIGUITY',
}

/** 五维度分数 (各维度 0-10) */
export interface DimensionScores {
  enthusiasm: number;
  initiative: number;
  caring: number;
  intimacy: number;
  positivity: number;
}

/** 聊天策略 */
export interface Strategy {
  summary: string;
  dos: string[];
  donts: string[];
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

// 前端专用类型

/** 分析响应 */
export interface AnalyzeResponse {
  id: number;
  report: AnalysisReport;
}

/** 历史记录列表响应 */
export interface HistoryListResponse {
  records: AnalysisRecordSummary[];
  total: number;
  page: number;
  pageSize: number;
}

/** 历史记录摘要 */
export interface AnalysisRecordSummary {
  id: number;
  favorabilityPercentage: number;
  level: FavorabilityLevel;
  createdAt: string;
}

/** 历史记录详情 */
export interface AnalysisRecordDetail {
  id: number;
  chatText: string;
  report: AnalysisReport;
  createdAt: string;
}

/** API 错误响应 */
export interface ApiError {
  error: {
    type: string;
    message: string;
  };
}

// 联系人相关

/** 联系人基础信息 */
export interface Contact {
  id: number;
  name: string;
  note: string | null;
  createdAt: string;
}

/** 联系人摘要（列表用） */
export interface ContactSummary {
  id: number;
  name: string;
  note: string | null;
  latestPercentage: number | null;
  latestAnalysisAt: string | null;
}

/** 联系人详情（含历史记录） */
export interface ContactDetail extends Contact {
  records: TrendDataPoint[];
}

/** 趋势数据点 */
export interface TrendDataPoint {
  id: number;
  favorabilityPercentage: number;
  level: string;
  createdAt: string;
}

// 风格分析

/** 风格指标 */
export interface StyleMetrics {
  userMessageCount: number;
  targetMessageCount: number;
  userAvgLength: number;
  targetAvgLength: number;
  userInitiateRatio: number;
  targetInitiateRatio: number;
  userEmojiFrequency: number;
  targetEmojiFrequency: number;
}

/** 风格分析结果 */
export interface StyleAnalysis {
  metrics: StyleMetrics;
  portrait: string;
  singleSideOnly?: boolean;
}

// 教练建议

/** 教练回复建议 */
export interface CoachSuggestion {
  reply: string;
  strategy: string;
}
