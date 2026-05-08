interface DonutSegment {
  label: string;
  value: number;
  color: string;
  categoryId?: string;
}

interface DonutChartProps {
  segments: DonutSegment[];
  total: number;
  size?: number;
  thickness?: number;
  hoveredId?: string | null;
  onHover?: (segment: DonutSegment | null, event?: React.MouseEvent<SVGPathElement>) => void;
}

export default function DonutChart({
  segments,
  total,
  size = 200,
  thickness = 32,
  hoveredId,
  onHover
}: DonutChartProps) {
  const radius = (size - thickness) / 2;
  const center = size / 2;

  let cumulativePercent = 0;

  const paths = segments.map((segment) => {
    const percent = total > 0 ? segment.value / total : 0;
    const startAngle = cumulativePercent * 360 - 90;
    const endAngle = (cumulativePercent + percent) * 360 - 90;
    cumulativePercent += percent;

    const startRad = (startAngle * Math.PI) / 180;
    const endRad = (endAngle * Math.PI) / 180;

    const x1 = center + radius * Math.cos(startRad);
    const y1 = center + radius * Math.sin(startRad);
    const x2 = center + radius * Math.cos(endRad);
    const y2 = center + radius * Math.sin(endRad);

    const largeArc = percent > 0.5 ? 1 : 0;

    const d = percent === 0
      ? ''
      : percent >= 1
        ? `M ${center} ${center - radius} A ${radius} ${radius} 0 1 1 ${center - 0.001} ${center - radius} Z`
        : `M ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2}`;

    return { ...segment, d, percent };
  }).filter(p => p.d);

  const isHovered = (seg: typeof paths[number]) =>
    hoveredId != null && (seg.categoryId === hoveredId || seg.label === hoveredId);

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      style={{ overflow: 'visible' }}
    >
      {paths.map((path, i) => {
        const hovered = isHovered(path);
        const dimmed = hoveredId != null && !hovered;
        return (
          <path
            key={i}
            d={path.d}
            fill="none"
            stroke={path.color}
            strokeWidth={hovered ? thickness + 6 : thickness}
            strokeLinecap="butt"
            opacity={dimmed ? 0.3 : 1}
            style={{
              transition: 'stroke-width 150ms ease, opacity 150ms ease',
              cursor: onHover ? 'pointer' : 'default'
            }}
            onMouseEnter={onHover ? e => onHover(path, e) : undefined}
            onMouseLeave={onHover ? () => onHover(null) : undefined}
          />
        );
      })}
    </svg>
  );
}
