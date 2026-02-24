import type { Strategy } from '../types';

interface StrategyCardProps {
  strategy: Strategy;
}

export default function StrategyCard({ strategy }: StrategyCardProps) {
  return (
    <div className="space-y-4">
      <p className="text-gray-600 text-sm leading-relaxed">{strategy.summary}</p>

      {strategy.dos.length > 0 && (
        <div className="rounded-xl bg-emerald-50/60 border border-emerald-100 p-4">
          <h4 className="text-xs font-semibold text-emerald-700 mb-2.5 uppercase tracking-wider">✅ 建议做</h4>
          <ul className="space-y-2">
            {strategy.dos.map((item, i) => (
              <li key={i} className="flex items-start gap-2.5 text-sm text-gray-600">
                <span className="shrink-0 w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {strategy.donts.length > 0 && (
        <div className="rounded-xl bg-red-50/60 border border-red-100 p-4">
          <h4 className="text-xs font-semibold text-red-600 mb-2.5 uppercase tracking-wider">❌ 不建议做</h4>
          <ul className="space-y-2">
            {strategy.donts.map((item, i) => (
              <li key={i} className="flex items-start gap-2.5 text-sm text-gray-600">
                <span className="shrink-0 w-1.5 h-1.5 rounded-full bg-red-400 mt-1.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
