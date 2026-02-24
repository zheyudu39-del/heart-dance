import {
  Chart as ChartJS,
  RadialLinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend,
} from 'chart.js';
import { Radar } from 'react-chartjs-2';
import type { DimensionScores } from '../types';

ChartJS.register(RadialLinearScale, PointElement, LineElement, Filler, Tooltip, Legend);

interface RadarChartProps {
  scores: DimensionScores;
}

const DIMENSION_LABELS = [
  '回复热情度',
  '主动程度',
  '关心程度',
  '暧昧亲密程度',
  '情绪积极度',
];

export default function RadarChart({ scores }: RadarChartProps) {
  const data = {
    labels: DIMENSION_LABELS,
    datasets: [
      {
        label: '维度分数',
        data: [
          scores.enthusiasm,
          scores.initiative,
          scores.caring,
          scores.intimacy,
          scores.positivity,
        ],
        backgroundColor: 'rgba(129, 140, 248, 0.25)',
        borderColor: 'rgba(99, 102, 241, 0.8)',
        borderWidth: 2,
        pointBackgroundColor: 'rgba(99, 102, 241, 1)',
        pointBorderColor: '#fff',
        pointBorderWidth: 1,
        pointRadius: 4,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: true,
    scales: {
      r: {
        min: 0,
        max: 10,
        ticks: {
          stepSize: 2,
          backdropColor: 'transparent',
        },
        pointLabels: {
          font: { size: 13 },
        },
      },
    },
    plugins: {
      legend: {
        display: false,
      },
    },
  };

  return (
    <div className="w-full max-w-md mx-auto">
      <Radar data={data} options={options} />
    </div>
  );
}
