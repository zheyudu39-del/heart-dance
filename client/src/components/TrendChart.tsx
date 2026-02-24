import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import type { TooltipItem } from 'chart.js';
import { Line } from 'react-chartjs-2';
import type { TrendDataPoint } from '../types';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

interface TrendChartProps {
  data: TrendDataPoint[];
}

export default function TrendChart({ data }: TrendChartProps) {
  if (data.length < 2) {
    return (
      <div className="glass-card rounded-2xl p-6 text-center">
        <p className="text-gray-400 text-sm">
          分析记录不足，至少需要 2 次分析才能生成趋势图
        </p>
      </div>
    );
  }

  const sorted = [...data].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  const labels = sorted.map((d) => new Date(d.createdAt).toLocaleDateString());
  const percentages = sorted.map((d) => d.favorabilityPercentage);

  const chartData = {
    labels,
    datasets: [
      {
        label: '好感度 %',
        data: percentages,
        borderColor: 'rgba(139, 92, 246, 1)',
        backgroundColor: (ctx: { chart: ChartJS }) => {
          const { chart } = ctx;
          const { ctx: canvasCtx, chartArea } = chart;
          if (!chartArea) return 'rgba(139, 92, 246, 0.1)';
          const gradient = canvasCtx.createLinearGradient(
            chartArea.left,
            0,
            chartArea.right,
            0
          );
          gradient.addColorStop(0, 'rgba(139, 92, 246, 0.3)');
          gradient.addColorStop(1, 'rgba(217, 70, 239, 0.3)');
          return gradient;
        },
        borderWidth: 2,
        pointBackgroundColor: 'rgba(139, 92, 246, 1)',
        pointBorderColor: '#fff',
        pointBorderWidth: 2,
        pointRadius: 5,
        pointHoverRadius: 7,
        tension: 0.3,
        fill: true,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: true,
    scales: {
      x: {
        grid: { color: 'rgba(0,0,0,0.05)' },
        ticks: { font: { size: 11 } },
      },
      y: {
        min: 0,
        max: 100,
        grid: { color: 'rgba(0,0,0,0.05)' },
        ticks: {
          stepSize: 20,
          callback: (value: number | string) => `${value}%`,
          font: { size: 11 },
        },
      },
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          title: (items: TooltipItem<'line'>[]) => {
            const idx = items[0]?.dataIndex;
            if (idx == null) return '';
            return new Date(sorted[idx].createdAt).toLocaleString();
          },
          label: (item: TooltipItem<'line'>) => {
            const point = sorted[item.dataIndex];
            return [
              `好感度: ${point.favorabilityPercentage}%`,
              `等级: ${point.level}`,
            ];
          },
        },
      },
    },
  };

  return (
    <div className="glass-card rounded-2xl p-6">
      <h3 className="text-sm font-semibold text-gray-800 mb-4 flex items-center gap-2">
        <span>📈</span> 好感度趋势
      </h3>
      <Line data={chartData} options={options} />
    </div>
  );
}
