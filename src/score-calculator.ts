import { DimensionScores, FavorabilityLevel } from './types.js';

/** 权重定义 */
const WEIGHTS = {
  enthusiasm: 0.30,
  initiative: 0.25,
  caring: 0.20,
  intimacy: 0.15,
  positivity: 0.10,
} as const;

/**
 * 评分计算器 - 根据五维度分数计算加权好感度百分比和等级
 */
export class ScoreCalculator {
  /**
   * 计算加权好感度百分比
   * 公式: (enthusiasm×0.30 + initiative×0.25 + caring×0.20 + intimacy×0.15 + positivity×0.10) × 10
   * 结果 clamped 到 [0, 100]
   */
  calculateWeightedScore(scores: DimensionScores): number {
    const weightedSum =
      scores.enthusiasm * WEIGHTS.enthusiasm +
      scores.initiative * WEIGHTS.initiative +
      scores.caring * WEIGHTS.caring +
      scores.intimacy * WEIGHTS.intimacy +
      scores.positivity * WEIGHTS.positivity;

    const percentage = weightedSum * 10;

    return Math.min(100, Math.max(0, percentage));
  }

  /**
   * 根据好感度百分比判定等级
   * 0-20: VERY_COLD, 21-40: NORMAL_FRIEND, 41-60: SLIGHT_INTEREST,
   * 61-80: OBVIOUS_LIKE, 81-100: DEEP_AMBIGUITY
   */
  determineFavorabilityLevel(percentage: number): FavorabilityLevel {
    if (percentage <= 20) {
      return FavorabilityLevel.VERY_COLD;
    } else if (percentage <= 40) {
      return FavorabilityLevel.NORMAL_FRIEND;
    } else if (percentage <= 60) {
      return FavorabilityLevel.SLIGHT_INTEREST;
    } else if (percentage <= 80) {
      return FavorabilityLevel.OBVIOUS_LIKE;
    } else {
      return FavorabilityLevel.DEEP_AMBIGUITY;
    }
  }
}
