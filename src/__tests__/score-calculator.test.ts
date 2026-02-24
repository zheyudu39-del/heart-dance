import { describe, it, expect } from 'vitest';
import { ScoreCalculator } from '../score-calculator.js';
import { DimensionScores, FavorabilityLevel } from '../types.js';

describe('ScoreCalculator', () => {
  const calculator = new ScoreCalculator();

  describe('calculateWeightedScore()', () => {
    it('should return 0 when all scores are 0', () => {
      const scores: DimensionScores = {
        enthusiasm: 0, initiative: 0, caring: 0, intimacy: 0, positivity: 0,
      };
      expect(calculator.calculateWeightedScore(scores)).toBe(0);
    });

    it('should return 100 when all scores are 10', () => {
      const scores: DimensionScores = {
        enthusiasm: 10, initiative: 10, caring: 10, intimacy: 10, positivity: 10,
      };
      expect(calculator.calculateWeightedScore(scores)).toBe(100);
    });

    it('should correctly apply weighted formula with known inputs', () => {
      const scores: DimensionScores = {
        enthusiasm: 8, initiative: 6, caring: 5, intimacy: 4, positivity: 7,
      };
      // (8×0.30 + 6×0.25 + 5×0.20 + 4×0.15 + 7×0.10) × 10
      // = (2.4 + 1.5 + 1.0 + 0.6 + 0.7) × 10
      // = 6.2 × 10 = 62
      expect(calculator.calculateWeightedScore(scores)).toBeCloseTo(62, 5);
    });

    it('should correctly weight enthusiasm at 30%', () => {
      const scores: DimensionScores = {
        enthusiasm: 10, initiative: 0, caring: 0, intimacy: 0, positivity: 0,
      };
      // 10 × 0.30 × 10 = 30
      expect(calculator.calculateWeightedScore(scores)).toBeCloseTo(30, 5);
    });

    it('should correctly weight initiative at 25%', () => {
      const scores: DimensionScores = {
        enthusiasm: 0, initiative: 10, caring: 0, intimacy: 0, positivity: 0,
      };
      expect(calculator.calculateWeightedScore(scores)).toBeCloseTo(25, 5);
    });

    it('should correctly weight caring at 20%', () => {
      const scores: DimensionScores = {
        enthusiasm: 0, initiative: 0, caring: 10, intimacy: 0, positivity: 0,
      };
      expect(calculator.calculateWeightedScore(scores)).toBeCloseTo(20, 5);
    });

    it('should correctly weight intimacy at 15%', () => {
      const scores: DimensionScores = {
        enthusiasm: 0, initiative: 0, caring: 0, intimacy: 10, positivity: 0,
      };
      expect(calculator.calculateWeightedScore(scores)).toBeCloseTo(15, 5);
    });

    it('should correctly weight positivity at 10%', () => {
      const scores: DimensionScores = {
        enthusiasm: 0, initiative: 0, caring: 0, intimacy: 0, positivity: 10,
      };
      expect(calculator.calculateWeightedScore(scores)).toBeCloseTo(10, 5);
    });

    it('should clamp result to 0 minimum', () => {
      const scores: DimensionScores = {
        enthusiasm: -1, initiative: -1, caring: -1, intimacy: -1, positivity: -1,
      };
      expect(calculator.calculateWeightedScore(scores)).toBe(0);
    });

    it('should clamp result to 100 maximum', () => {
      const scores: DimensionScores = {
        enthusiasm: 15, initiative: 15, caring: 15, intimacy: 15, positivity: 15,
      };
      expect(calculator.calculateWeightedScore(scores)).toBe(100);
    });
  });

  describe('determineFavorabilityLevel()', () => {
    it('should return VERY_COLD for 0', () => {
      expect(calculator.determineFavorabilityLevel(0)).toBe(FavorabilityLevel.VERY_COLD);
    });

    it('should return VERY_COLD for 20', () => {
      expect(calculator.determineFavorabilityLevel(20)).toBe(FavorabilityLevel.VERY_COLD);
    });

    it('should return NORMAL_FRIEND for 21', () => {
      expect(calculator.determineFavorabilityLevel(21)).toBe(FavorabilityLevel.NORMAL_FRIEND);
    });

    it('should return NORMAL_FRIEND for 40', () => {
      expect(calculator.determineFavorabilityLevel(40)).toBe(FavorabilityLevel.NORMAL_FRIEND);
    });

    it('should return SLIGHT_INTEREST for 41', () => {
      expect(calculator.determineFavorabilityLevel(41)).toBe(FavorabilityLevel.SLIGHT_INTEREST);
    });

    it('should return SLIGHT_INTEREST for 60', () => {
      expect(calculator.determineFavorabilityLevel(60)).toBe(FavorabilityLevel.SLIGHT_INTEREST);
    });

    it('should return OBVIOUS_LIKE for 61', () => {
      expect(calculator.determineFavorabilityLevel(61)).toBe(FavorabilityLevel.OBVIOUS_LIKE);
    });

    it('should return OBVIOUS_LIKE for 80', () => {
      expect(calculator.determineFavorabilityLevel(80)).toBe(FavorabilityLevel.OBVIOUS_LIKE);
    });

    it('should return DEEP_AMBIGUITY for 81', () => {
      expect(calculator.determineFavorabilityLevel(81)).toBe(FavorabilityLevel.DEEP_AMBIGUITY);
    });

    it('should return DEEP_AMBIGUITY for 100', () => {
      expect(calculator.determineFavorabilityLevel(100)).toBe(FavorabilityLevel.DEEP_AMBIGUITY);
    });

    it('should return correct level for mid-range values', () => {
      expect(calculator.determineFavorabilityLevel(10)).toBe(FavorabilityLevel.VERY_COLD);
      expect(calculator.determineFavorabilityLevel(30)).toBe(FavorabilityLevel.NORMAL_FRIEND);
      expect(calculator.determineFavorabilityLevel(50)).toBe(FavorabilityLevel.SLIGHT_INTEREST);
      expect(calculator.determineFavorabilityLevel(70)).toBe(FavorabilityLevel.OBVIOUS_LIKE);
      expect(calculator.determineFavorabilityLevel(90)).toBe(FavorabilityLevel.DEEP_AMBIGUITY);
    });
  });
});
