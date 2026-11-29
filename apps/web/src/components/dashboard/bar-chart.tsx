'use client';
import { useEffect, useRef, useState } from 'react';
import { toFa } from '@/lib/links';

export interface ChartSeries {
  name: string;
  values: number[];
  /** CSS color, defaults to the foreground */
  color?: string;
}

const MIN_WIDTH = 240;
const LABEL_SLOT = 64; // px each x-axis label needs, so labels never overlap

/**
 * Dependency-free grouped bar chart that fits its container. It measures the available width and draws at that exact size,
 * so text stays a readable 11px on a phone instead of shrinking with the page, and it shows fewer x-axis labels when narrow.
 * Labels run right-to-left (oldest on the right) to match the RTL interface.
 * Accessible: an image with a summary, per-bar tooltips, and the full data as a hidden table for screen readers.
 */
export function BarChart({ labels, series, height = 200, format = toFa }: {
  labels: string[]; series: ChartSeries[]; height?: number; format?: (n: number) => string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setW(Math.max(MIN_WIDTH, Math.round(el.clientWidth)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const padTop = 12;
  const padBottom = 28;
  const plotH = height - padTop - padBottom;
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const groupW = W / Math.max(1, labels.length);
  const barW = Math.max(2, Math.min(24, (groupW * 0.7) / series.length));
  const showEvery = Math.ceil(labels.length / Math.max(2, Math.floor(W / LABEL_SLOT)));
  const total = series.map((s) => `${s.name}: ${format(s.values.reduce((a, b) => a + b, 0))}`).join('، ');

  return (
    <figure className="w-full min-w-0">
      <div ref={box} className="w-full">
        <svg width={W} height={height} viewBox={`0 0 ${W} ${height}`} role="img" aria-label={total} className="block max-w-full overflow-visible">
          {[0.25, 0.5, 0.75, 1].map((f) => (
            <line key={f} x1={0} x2={W} y1={padTop + plotH * (1 - f)} y2={padTop + plotH * (1 - f)} stroke="var(--border)" strokeWidth={1} />
          ))}
          {labels.map((label, i) => {
            const groupRight = W - i * groupW; // index 0 (oldest) sits on the right
            return (
              <g key={label}>
                {series.map((s, si) => {
                  const v = s.values[i] ?? 0;
                  const h = (v / max) * plotH;
                  const x = groupRight - groupW / 2 - (series.length * barW) / 2 + si * barW;
                  return (
                    <rect key={s.name} x={x} y={padTop + plotH - h} width={barW - 1} height={Math.max(h, v > 0 ? 2 : 0)} rx={2} fill={s.color ?? 'var(--foreground)'}>
                      <title>{`${label} | ${s.name}: ${format(v)}`}</title>
                    </rect>
                  );
                })}
                {i % showEvery === 0 && (
                  <text x={groupRight - groupW / 2} y={height - 8} textAnchor="middle" fontSize={11} fill="var(--muted-foreground)">{label}</text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      {series.length > 1 && (
        <figcaption className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {series.map((s) => (
            <span key={s.name} className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: s.color ?? 'var(--foreground)' }} aria-hidden="true" />
              {s.name}
            </span>
          ))}
        </figcaption>
      )}
      <table className="sr-only">
        <caption>{total}</caption>
        <thead><tr><th>#</th>{series.map((s) => <th key={s.name}>{s.name}</th>)}</tr></thead>
        <tbody>
          {labels.map((l, i) => (
            <tr key={l}><th>{l}</th>{series.map((s) => <td key={s.name}>{format(s.values[i] ?? 0)}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** Horizontal share bars (e.g. subscription status mix). */
export function ShareBars({ rows }: { rows: { label: string; value: number }[] }) {
  const total = rows.reduce((n, r) => n + r.value, 0) || 1;
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="mb-1 flex justify-between text-xs">
            <span>{r.label}</span>
            <span className="tabular-nums text-muted-foreground">{toFa(r.value)}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted" role="presentation">
            <div className="h-full rounded-full bg-primary" style={{ width: `${(r.value / total) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
