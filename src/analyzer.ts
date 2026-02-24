import { AnalysisReport, DimensionScores, FavorabilityLevel, SenderType } from './types.js';
import { MessageParser } from './message-parser.js';
import { DimensionAnalyzer } from './dimension-analyzer.js';
import { ScoreCalculator } from './score-calculator.js';
import { StrategyGenerator } from './strategy-generator.js';

const parser = new MessageParser();
const dimensionAnalyzer = new DimensionAnalyzer();
const scoreCalculator = new ScoreCalculator();
const strategyGenerator = new StrategyGenerator();

/**
 * 根据好感度等级和维度分数生成态度分析文字描述（中文，1-3句）
 */
function generateAttitudeText(scores: DimensionScores, level: FavorabilityLevel): string {
  switch (level) {
    case FavorabilityLevel.DEEP_AMBIGUITY:
      return '对方回复积极热情，主动发起话题并持续关心你的状态，表现出强烈的好感和亲密意愿。整体互动非常融洽，关系已进入深度暧昧阶段。';

    case FavorabilityLevel.OBVIOUS_LIKE:
      return '对方回复积极热情，主动发起话题，表现出明显的好感和关心。聊天氛围轻松愉快，对方愿意投入时间和精力维持对话。';

    case FavorabilityLevel.SLIGHT_INTEREST: {
      const parts: string[] = ['对方表现出一定的兴趣和好感。'];
      if (scores.enthusiasm >= 5) {
        parts.push('回复较为积极，愿意参与对话。');
      } else {
        parts.push('回复热情度一般，但仍保持互动。');
      }
      if (scores.initiative >= 5) {
        parts.push('偶尔会主动发起话题。');
      }
      return parts.join('');
    }

    case FavorabilityLevel.NORMAL_FRIEND: {
      const parts: string[] = ['对方态度较为平淡，处于普通朋友的互动水平。'];
      if (scores.caring < 3) {
        parts.push('较少主动关心你的状态。');
      }
      if (scores.initiative < 3) {
        parts.push('很少主动发起话题。');
      }
      return parts.join('');
    }

    case FavorabilityLevel.VERY_COLD:
      return '对方回复简短冷淡，缺乏主动性，整体态度较为消极。建议适当降低聊天频率，寻找更好的互动方式。';
  }
}

/**
 * 主分析函数 - 分析聊天记录并生成完整的情感分析报告
 *
 * 管道流程: MessageParser → DimensionAnalyzer → ScoreCalculator → StrategyGenerator → AnalysisReport
 *
 * @param rawInput 原始聊天记录文本
 * @returns 完整的分析报告
 * @throws EmptyInputError 输入为空
 * @throws ParseError 格式不匹配
 * @throws InsufficientDataError 仅单方消息
 */
export function analyzeChatSentiment(rawInput: string): AnalysisReport {
  // 第1步：解析消息
  const messages = parser.parse(rawInput);

  // 第2步：五维度分析
  const dimensionScores = dimensionAnalyzer.analyze(messages);

  // 第3步：加权计算好感度
  const favorabilityPercentage = scoreCalculator.calculateWeightedScore(dimensionScores);
  const level = scoreCalculator.determineFavorabilityLevel(favorabilityPercentage);

  // 第4步：生成策略和话术
  const strategy = strategyGenerator.generateStrategy(level, dimensionScores);
  const suggestedReplies = strategyGenerator.generateSuggestedReplies(level, messages);

  // 第5步：生成态度分析描述
  const attitudeAnalysis = generateAttitudeText(dimensionScores, level);

  // 第6步：检查对方消息数量，不足3条时附带警告
  const targetMessageCount = messages.filter((m) => m.sender === SenderType.TARGET).length;

  const report: AnalysisReport = {
    favorabilityPercentage,
    level,
    dimensionScores,
    attitudeAnalysis,
    strategy,
    suggestedReplies,
  };

  if (targetMessageCount < 3) {
    report.warning = '对方消息少于3条，样本量不足可能影响分析准确性';
  }

  return report;
}
