import type { AnalysisReport } from '../types';
import { LEVEL_COLORS, LEVEL_LABELS } from '../utils/constants';
import { FavorabilityLevel } from '../types';
import RadarChart from './RadarChart';
import StrategyCard from './StrategyCard';
import StyleComparisonChart from './StyleComparisonChart';

interface ResultDisplayProps {
  report: AnalysisReport;
}

/** 各等级的百分比范围和沟通建议 */
const LEVEL_GUIDE: Record<FavorabilityLevel, { range: string; tone: string; expressions: string[] }> = {
  [FavorabilityLevel.VERY_COLD]: {
    range: '0 ~ 20%',
    tone: '保持礼貌距离，不要过度热情',
    expressions: [
      '用轻松的话题打开局面，比如分享有趣的事',
      '不要追问私人问题，先建立基本好感',
      '适当幽默，展示你有趣的一面',
    ],
  },
  [FavorabilityLevel.NORMAL_FRIEND]: {
    range: '21 ~ 40%',
    tone: '友好自然，适度展示关心',
    expressions: [
      '可以聊一些共同兴趣的话题',
      '偶尔关心对方的日常，但不要太频繁',
      '分享一些你的生活趣事，制造共鸣',
    ],
  },
  [FavorabilityLevel.SLIGHT_INTEREST]: {
    range: '41 ~ 60%',
    tone: '可以适当升温，制造暧昧氛围',
    expressions: [
      '可以开一些轻度玩笑和调侃',
      '适当表达"和你聊天很开心"之类的正反馈',
      '找机会约线下见面，推进关系',
    ],
  },
  [FavorabilityLevel.OBVIOUS_LIKE]: {
    range: '61 ~ 80%',
    tone: '大胆表达好感，制造更多独处机会',
    expressions: [
      '可以直接说"我很喜欢和你在一起的感觉"',
      '主动约会，制造浪漫氛围',
      '适当表达想念，比如"今天突然想到你"',
    ],
  },
  [FavorabilityLevel.DEEP_AMBIGUITY]: {
    range: '81 ~ 100%',
    tone: '关系已经很亲密，可以考虑表白',
    expressions: [
      '直接表达你的心意，对方大概率会接受',
      '选一个有意义的时刻和场景表白',
      '真诚地说出你的感受，不需要太多技巧',
    ],
  },
};

export default function ResultDisplay({ report }: ResultDisplayProps) {
  const colors = LEVEL_COLORS[report.level];
  const label = LEVEL_LABELS[report.level];
  const guide = LEVEL_GUIDE[report.level];
  const pct = report.favorabilityPercentage;
  const shouldConfess = pct >= 90;

  return (
    <div className="space-y-6 animate-in">
      {/* 好感度百分比 Hero */}
      <div className="glass-card rounded-2xl overflow-hidden">
        <div className={`bg-gradient-to-r ${colors.gradient} px-6 py-10 text-center relative overflow-hidden`}>
          <div className="absolute -top-10 -right-10 w-40 h-40 bg-white/10 rounded-full" />
          <div className="absolute -bottom-8 -left-8 w-32 h-32 bg-white/10 rounded-full" />

          <p className="text-6xl font-extrabold text-white drop-shadow-sm relative">
            {pct}<span className="text-3xl">%</span>
          </p>
          <div className="mt-3 inline-flex items-center gap-2 bg-white/20 backdrop-blur-sm rounded-full px-4 py-1.5">
            <span className="text-lg">{colors.emoji}</span>
            <span className="text-white font-medium text-sm">{label}</span>
          </div>
        </div>

        {/* 好感度进度条 */}
        <div className="px-6 py-4 space-y-2">
          <div className="w-full h-3 bg-gray-200 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full bg-gradient-to-r ${colors.gradient} transition-all duration-1000 ease-out`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="flex justify-between text-xs text-gray-400">
            <span>🥶 冷淡</span>
            <span>🤝 朋友</span>
            <span>😊 好感</span>
            <span>😍 喜欢</span>
            <span>💘 暧昧</span>
          </div>
        </div>
      </div>

      {/* 90%+ 表白推荐 */}
      {shouldConfess && (
        <div className="relative glass-card rounded-2xl overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-r from-pink-500/20 to-red-500/20 animate-pulse" />
          <div className="relative px-6 py-6 text-center space-y-3">
            <p className="text-4xl">💝🎉💝</p>
            <h3 className="text-lg font-bold text-pink-600">强烈建议表白</h3>
            <p className="text-sm text-gray-600 leading-relaxed">
              好感度已达 <span className="font-bold text-pink-600">{pct}%</span>，
              对方对你的好感非常明显。现在是表白的最佳时机，
              选一个有意义的时刻，真诚地表达你的心意吧。
            </p>
            <div className="pt-2 space-y-2">
              <p className="text-xs font-semibold text-pink-500">💡 表白话术参考：</p>
              <div className="space-y-1.5">
                <div className="text-sm text-gray-700 bg-pink-50 rounded-xl px-4 py-2.5 cursor-pointer hover:bg-pink-100 transition-colors"
                  onClick={() => navigator.clipboard.writeText('其实我想了很久，我发现我真的很喜欢你，不是普通朋友的那种喜欢。')}>
                  "其实我想了很久，我发现我真的很喜欢你，不是普通朋友的那种喜欢。"
                  <span className="text-xs text-pink-400 ml-1">点击复制</span>
                </div>
                <div className="text-sm text-gray-700 bg-pink-50 rounded-xl px-4 py-2.5 cursor-pointer hover:bg-pink-100 transition-colors"
                  onClick={() => navigator.clipboard.writeText('和你在一起的每一刻我都很开心，我想正式问你，你愿意做我的另一半吗？')}>
                  "和你在一起的每一刻我都很开心，我想正式问你，你愿意做我的另一半吗？"
                  <span className="text-xs text-pink-400 ml-1">点击复制</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 好感等级说明 + 沟通建议 */}
      <div className="glass-card rounded-2xl p-6 space-y-4">
        <h3 className="text-sm font-semibold text-gray-800 flex items-center gap-2">
          <span>💡</span> 当前阶段沟通建议
        </h3>
        <div className="flex items-center gap-3 mb-2">
          <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium ${colors.bg} ${colors.text}`}>
            {colors.emoji} {label}（{guide.range}）
          </span>
        </div>
        <p className="text-sm text-gray-500 italic">🎯 {guide.tone}</p>
        <div className="space-y-2">
          {guide.expressions.map((expr, i) => (
            <div key={i} className="flex items-start gap-2.5 text-sm text-gray-600">
              <span className="shrink-0 w-5 h-5 rounded-full bg-violet-100 text-violet-600 text-xs flex items-center justify-center font-medium mt-0.5">
                {i + 1}
              </span>
              <span>{expr}</span>
            </div>
          ))}
        </div>
      </div>

      {/* 五等级一览 */}
      <div className="glass-card rounded-2xl p-6 space-y-3">
        <h3 className="text-sm font-semibold text-gray-800 flex items-center gap-2">
          <span>📊</span> 好感度等级一览
        </h3>
        <div className="space-y-2">
          {Object.values(FavorabilityLevel).map((lvl) => {
            const c = LEVEL_COLORS[lvl];
            const l = LEVEL_LABELS[lvl];
            const g = LEVEL_GUIDE[lvl];
            const isActive = lvl === report.level;
            return (
              <div
                key={lvl}
                className={`flex items-center gap-3 px-3 py-2 rounded-xl text-sm transition-all ${
                  isActive ? `${c.bg} ${c.text} font-semibold ring-2 ${c.accent}` : 'text-gray-400'
                }`}
              >
                <span>{c.emoji}</span>
                <span className="w-20">{l}</span>
                <span className="text-xs">{g.range}</span>
                {isActive && <span className="ml-auto text-xs">← 当前</span>}
              </div>
            );
          })}
        </div>
      </div>

      {/* 警告信息 */}
      {report.warning && (
        <div className="flex items-start gap-3 rounded-2xl bg-amber-50/80 backdrop-blur border border-amber-200 px-5 py-4 text-amber-700 text-sm">
          <span className="shrink-0 text-lg">⚠️</span>
          <p>{report.warning}</p>
        </div>
      )}

      {/* 五维度雷达图 */}
      <div className="glass-card rounded-2xl p-6">
        <h3 className="text-sm font-semibold text-gray-800 mb-4 flex items-center gap-2">
          <span>📊</span> 五维度分析
        </h3>
        <RadarChart scores={report.dimensionScores} />
      </div>

      {/* 态度分析 */}
      <div className="glass-card rounded-2xl p-6">
        <h3 className="text-sm font-semibold text-gray-800 mb-3 flex items-center gap-2">
          <span>🔍</span> 态度分析
        </h3>
        <p className="text-gray-600 text-sm leading-relaxed">{report.attitudeAnalysis}</p>
      </div>

      {/* 聊天风格分析 */}
      {report.styleAnalysis && (
        <StyleComparisonChart styleAnalysis={report.styleAnalysis} />
      )}

      {/* 策略建议 */}
      <div className="glass-card rounded-2xl p-6">
        <h3 className="text-sm font-semibold text-gray-800 mb-4 flex items-center gap-2">
          <span>🎯</span> 策略建议
        </h3>
        <StrategyCard strategy={report.strategy} />
      </div>

      {/* 推荐回复话术 */}
      {report.suggestedReplies.length > 0 && (
        <div className="glass-card rounded-2xl p-6">
          <h3 className="text-sm font-semibold text-gray-800 mb-4 flex items-center gap-2">
            <span>💬</span> 推荐回复话术
          </h3>
          <div className="space-y-2.5">
            {report.suggestedReplies.map((reply, i) => (
              <div
                key={i}
                className="group flex items-start gap-3 rounded-xl bg-gradient-to-r from-violet-50 to-fuchsia-50 border border-violet-100 px-4 py-3 hover:shadow-md hover:shadow-violet-500/5 transition-all cursor-pointer"
                onClick={() => navigator.clipboard.writeText(reply)}
                title="点击复制"
              >
                <span className="shrink-0 w-6 h-6 rounded-full bg-violet-500 text-white text-xs flex items-center justify-center font-medium">
                  {i + 1}
                </span>
                <span className="text-sm text-gray-700 flex-1">{reply}</span>
                <span className="text-xs text-gray-400 opacity-0 group-hover:opacity-100 transition-opacity">复制</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
