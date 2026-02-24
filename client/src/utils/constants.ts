import { FavorabilityLevel } from '../types';

/** 好感度等级对应的样式配置 */
export const LEVEL_COLORS: Record<FavorabilityLevel, { bg: string; text: string; accent: string; gradient: string; emoji: string }> = {
  [FavorabilityLevel.VERY_COLD]:       { bg: 'bg-blue-50',    text: 'text-blue-600',    accent: 'ring-blue-300',    gradient: 'from-blue-400 to-cyan-400',       emoji: '🥶' },
  [FavorabilityLevel.NORMAL_FRIEND]:   { bg: 'bg-slate-50',   text: 'text-slate-600',   accent: 'ring-slate-300',   gradient: 'from-slate-400 to-gray-400',      emoji: '🤝' },
  [FavorabilityLevel.SLIGHT_INTEREST]: { bg: 'bg-amber-50',   text: 'text-amber-600',   accent: 'ring-amber-300',   gradient: 'from-amber-400 to-yellow-400',    emoji: '😊' },
  [FavorabilityLevel.OBVIOUS_LIKE]:    { bg: 'bg-orange-50',  text: 'text-orange-600',  accent: 'ring-orange-300',  gradient: 'from-orange-400 to-rose-400',     emoji: '😍' },
  [FavorabilityLevel.DEEP_AMBIGUITY]:  { bg: 'bg-pink-50',    text: 'text-pink-600',    accent: 'ring-pink-300',    gradient: 'from-pink-400 to-fuchsia-500',    emoji: '💘' },
};

/** 好感度等级中文标签 */
export const LEVEL_LABELS: Record<FavorabilityLevel, string> = {
  [FavorabilityLevel.VERY_COLD]: '非常冷淡',
  [FavorabilityLevel.NORMAL_FRIEND]: '普通朋友',
  [FavorabilityLevel.SLIGHT_INTEREST]: '有点好感',
  [FavorabilityLevel.OBVIOUS_LIKE]: '明显喜欢',
  [FavorabilityLevel.DEEP_AMBIGUITY]: '深度暧昧',
};

/** 错误类型对应的中文提示信息 */
export const ERROR_MESSAGES: Record<string, string> = {
  EmptyInputError: '请输入有效的聊天记录',
  ParseError: '聊天记录格式不正确，请使用 [用户/对方] HH:mm 内容 的格式',
  InsufficientDataError: '聊天记录需要包含双方的对话',
  InternalError: '服务器内部错误，请稍后重试',
};
