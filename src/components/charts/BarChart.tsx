interface BarDataPoint {
  label: string;
  income: number;
  expenses: number;
}

interface BarChartProps {
  data: BarDataPoint[];
  height?: number;
}

export default function BarChart({ data, height = 280 }: BarChartProps) {
  const maxValue = Math.max(...data.flatMap(d => [d.income, d.expenses]), 1);
  const barWidth = 20;
  const gap = 8;
  const groupWidth = barWidth * 2 + gap + 20;
  const paddingLeft = 46;
  const paddingRight = 12;
  const paddingTop = 8;
  const paddingBottom = 48;
  const chartHeight = height - paddingTop - paddingBottom;
  const svgWidth = Math.max(data.length * groupWidth + paddingLeft + paddingRight, 300);

  const formatLabel = (label: string) => {
    const [year, month] = label.split('-');
    const date = new Date(parseInt(year), parseInt(month) - 1);
    return date.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
  };

  const formatValue = (val: number) => {
    if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(1)}M`;
    if (val >= 1000) return `$${(val / 1000).toFixed(1)}k`;
    return `$${val.toFixed(0)}`;
  };

  return (
    <svg width="100%" height={height} viewBox={`0 0 ${svgWidth} ${height}`} preserveAspectRatio="xMidYMid meet">
      {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
        const y = paddingTop + chartHeight * (1 - tick);
        return (
          <g key={tick}>
            <line
              x1={paddingLeft}
              x2={svgWidth - paddingRight}
              y1={y}
              y2={y}
              stroke="rgba(148,163,184,0.12)"
              strokeWidth={1}
            />
            <text
              x={paddingLeft - 6}
              y={y + 4}
              textAnchor="end"
              fontSize={11}
              fill="rgba(148,163,184,0.65)"
            >
              {formatValue(maxValue * tick)}
            </text>
          </g>
        );
      })}

      {data.map((point, i) => {
        const x = paddingLeft + i * groupWidth;
        const incomeH = (point.income / maxValue) * chartHeight;
        const expenseH = (point.expenses / maxValue) * chartHeight;
        const incomeY = paddingTop + chartHeight - incomeH;
        const expenseY = paddingTop + chartHeight - expenseH;

        return (
          <g key={i}>
            <rect
              x={x}
              y={incomeY}
              width={barWidth}
              height={Math.max(incomeH, 0)}
              rx={4}
              fill="rgba(52,211,153,0.75)"
            />
            <rect
              x={x + barWidth + gap}
              y={expenseY}
              width={barWidth}
              height={Math.max(expenseH, 0)}
              rx={4}
              fill="rgba(248,113,113,0.75)"
            />
            <text
              x={x + barWidth + gap / 2}
              y={height - 10}
              textAnchor="middle"
              fontSize={11}
              fill="rgba(148,163,184,0.7)"
            >
              {formatLabel(point.label)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
