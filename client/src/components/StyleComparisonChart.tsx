import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
  Legend,
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
import type { StyleAnalysis } from '../types';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

interface StyleComparisonChartProps {
  styleAnalysis: StyleAnalysis;
}

const METRIC_LABELS = [
  '消息数量',
  '平均消息长度',
  '话题发起比例',
  '表情使用频率',
];

export default function StyleComparisonChart({ styleAnalysis }: StyleComparisonChartProps) {
  const { metrics, portrait, singleSideOnly } = styleAnalysis;

  if (singleSideOnly) {
    return (
      <div className="glass-card rounded-2xl p-6 space-y-4">
        <h3 className="text-sm font-semibold text-gray-800 flex items-center gap-2">
          <span>🎭</span> 聊天风格对比
        </h3>
        <p className="text-gray-400 text-sm text-center py-4">
          缺少对方消息，无法生成完整风格对比
        </p>
        {portrait && (
          <p className="text-gray-600 text-sm leading-relaxed">{portrait}</p>
        )}
      </div>
    );
  }

  const userData = [
    metrics.userMessageCount,
    metrics.userAvgLength,
    metrics.userInitiateRatio * 100,
    metrics.userEmojiFrequency * 100,
  ];

  const targetData = [
    metrics.targetMessageCount,
    metrics.targetAvgLength,
    metrics.targetInitiateRatio * 100,
    metrics.targetEmojiFrequency * 100,
  ];

  const chartData = {
    labels: METRIC_LABELS,
    datasets: [
      {
        label: '你',
        data: userData,
        backgroundColor: 'rgba(139, 92, 246, 0.7)',
        borderColor: 'rgba(139, 92, 246, 1)',
        borderWidth: 1,
        borderRadius: 4,
      },
      {
        label: '对方',
        data: targetData,
        backgroundColor: 'rgba(217, 70, 239, 0.7)',
        borderColor: 'rgba(217, 70, 239, 1)',
        borderWidth: 1,
        borderRadius: 4,
      },
    ],
  };

  const options = {
    indexAxis: 'y' as const,
    responsive: true,
    maintainAspectRatio: true,
    scales: {
      x: {
        beginAtZero: true,
        grid: { color: 'rgba(0,0,0,0.05)' },
        ticks: { font: { size: 11 } },
      },
      y: {
        grid: { display: false },
        ticks: { font: { size: 12 } },
      },
    },
    plugins: {
      legend: {
        position: 'top' as const,
        labels: {
          usePointStyle: true,
          pointStyle: 'circle',
          padding: 16,
          font: { size: 12 },
        },
      },
      tooltip: {
        callbacks: {
          label: (ctx: { dataset: { label?: string }; raw: unknown }) => {
            const label = ctx.dataset.label ?? '';
            const idx = METRIC_LABELS.indexOf(
              (ctx as unknown as { label: string }).label
            );
            const value = ctx.raw as number;
            if (idx >= 2) {
              return `${label}: ${value.toFixed(1)}%`;
            }
            return `${label}: ${Number(value.toFixed(1))}`;
          },
        },
      },
    },
  };

  return (
    <div className="glass-card rounded-2xl p-6 space-y-4">
      <h3 className="text-sm font-semibold text-gray-800 flex items-center gap-2">
        <span>🎭</span> 聊天风格对比
      </h3>
      <Bar data={chartData} options={options} />
      {portrait && (
        <div className="mt-4 pt-4 border-t border-gray-100">
          <h4 className="text-sm font-medium text-gray-700 mb-2 flex items-center gap-1.5">
            <span>📝</span> 关系画像
          </h4>
          <p className="text-gray-600 text-sm leading-relaxed">{portrait}</p>
        </div>
      )}
    </div>
  );
}
