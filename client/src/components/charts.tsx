import { useEffect, useRef, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts';
import type { HeatmapDay } from '@/api/types';
import { formatShortDay } from '@/lib/dates';

// One theme for every chart, so nothing on a page can drift out of the palette. The
// series colours are literals rather than `var(--token)`: an SVG presentation attribute
// does not reliably resolve a CSS variable, and a bar painted black on a dark surface is
// a chart that looks broken. These values mirror styles/index.css.
const AXIS = { stroke: '#a6b1c0', fontSize: 11 };
const GRID = '#26303a';
const ACCENT = '#62a8a0';
const ACCENT_STRONG = '#7cc0b6';

const tooltipStyle = {
  background: 'var(--raised)',
  border: '1px solid var(--line)',
  borderRadius: 8,
  fontSize: 12,
  color: 'var(--ink)',
};

// Charts are measured here rather than by Recharts' ResponsiveContainer, which reports a
// width of 0 on its first pass and draws nothing until a later frame: a capture, or a
// person who scrolls fast, sees an empty panel. This measures synchronously on mount and
// then tracks the element, so the series is drawn in the same frame the container has a
// width.
function useMeasuredWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    // A zero is never accepted: a layout pass during a resize (or a mount before styles
    // land) reports 0 for one frame, and letting that through unmounts the chart for good,
    // because no later event fires once the width is back to what it already was.
    const measure = () => {
      const next = element.clientWidth;
      if (next > 0) setWidth(next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return { ref, width };
}

export function BarCard({
  data,
  xKey,
  yKey,
  height = 180,
  color = ACCENT,
}: {
  data: Record<string, string | number>[];
  xKey: string;
  yKey: string;
  height?: number;
  color?: string;
}) {
  const { ref, width } = useMeasuredWidth<HTMLDivElement>();

  return (
    <div ref={ref} style={{ height }}>
      {width > 0 ? (
        <BarChart width={width} height={height} data={data} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey={xKey} tick={AXIS} axisLine={{ stroke: GRID }} tickLine={false} />
          <YAxis tick={AXIS} axisLine={false} tickLine={false} allowDecimals={false} />
          <Tooltip contentStyle={tooltipStyle} cursor={{ fill: '#171d24' }} />
          <Bar dataKey={yKey} fill={color} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
        </BarChart>
      ) : null}
    </div>
  );
}

export function LineCard({
  data,
  xKey,
  yKey,
  height = 180,
  domain,
}: {
  data: Record<string, string | number>[];
  xKey: string;
  yKey: string;
  height?: number;
  // A rating series is a small band around a large number: drawn from zero it is a flat
  // line at the top. Pass an explicit domain where the absolute baseline is not the point.
  domain?: [number | string, number | string];
}) {
  const { ref, width } = useMeasuredWidth<HTMLDivElement>();

  return (
    <div ref={ref} style={{ height }}>
      {width > 0 ? (
        <LineChart width={width} height={height} data={data} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey={xKey} tick={AXIS} axisLine={{ stroke: GRID }} tickLine={false} />
          <YAxis tick={AXIS} axisLine={false} tickLine={false} allowDecimals={false} domain={domain ?? [0, 'auto']} />
          <Tooltip contentStyle={tooltipStyle} />
          <Line type="monotone" dataKey={yKey} stroke={ACCENT} strokeWidth={2} dot={data.length < 20} isAnimationActive={false} />
        </LineChart>
      ) : null}
    </div>
  );
}

// A year of days in columns of a week, the way a contribution graph reads. Quiet days are
// drawn as an empty cell rather than skipped, so the shape of the year is honest.
export function Heatmap({ days }: { days: HeatmapDay[] }) {
  const max = days.reduce((highest, day) => Math.max(highest, day.value), 0);
  const level = (value: number) => {
    if (value === 0) return '#171d24';
    if (max === 0) return '#171d24';
    const ratio = value / max;
    if (ratio <= 0.25) return '#24413f';
    if (ratio <= 0.5) return '#33605c';
    if (ratio <= 0.75) return '#4a8681';
    return ACCENT_STRONG;
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1">
        {days.map((day) => (
          <span
            key={day.dayKey}
            title={
              formatShortDay(day.dayKey) +
              ': ' +
              day.value +
              ' (journal ' +
              day.breakdown.journal +
              ', habits ' +
              day.breakdown.habits +
              ', problems ' +
              day.breakdown.problems +
              ', contributions ' +
              day.breakdown.contributions +
              ')'
            }
            style={{ background: level(day.value) }}
            className="h-3 w-3 rounded-[3px]"
          />
        ))}
      </div>
      <div className="flex items-center gap-2 text-data text-muted">
        <span>quiet</span>
        {['#171d24', '#24413f', '#33605c', '#4a8681', '#7cc0b6'].map(
          (background) => (
            <span key={background} style={{ background }} className="h-3 w-3 rounded-[3px]" />
          )
        )}
        <span>busy</span>
      </div>
    </div>
  );
}

export const chartColors = { accent: ACCENT, grid: GRID, axis: AXIS.stroke };
export { Cell };
