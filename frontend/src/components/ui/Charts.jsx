import { useState } from 'react';
import { Table2, BarChart3 } from 'lucide-react';

/** Toggle between a chart and its data table (accessibility: table view always available). */
export function ChartFrame({ title, description, legend, table, children }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <section className="card">
      <header className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
          {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
        </div>
        <button onClick={() => setAsTable((v) => !v)} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100" aria-pressed={asTable}>
          {asTable ? <><BarChart3 className="h-3.5 w-3.5" /> Chart</> : <><Table2 className="h-3.5 w-3.5" /> Table</>}
        </button>
      </header>
      <div className="p-5">
        {!asTable && legend && <div className="mb-4 flex flex-wrap gap-4 text-xs text-slate-600">{legend}</div>}
        {asTable ? table : children}
      </div>
    </section>
  );
}

export const LegendItem = ({ color, label }) => (
  <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} />{label}</span>
);

/** Horizontal single-series bars, direct-labelled with the value. */
export function HBarChart({ data, color = 'var(--color-series-1)', unit = '' }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <ul className="space-y-3">
      {data.map((d) => (
        <li key={d.label} className="group grid grid-cols-[minmax(90px,140px)_1fr_auto] items-center gap-3 text-sm" title={`${d.label}: ${d.value}${unit}`}>
          <span className="truncate text-slate-600">{d.label}</span>
          <span className="relative h-3 rounded-r bg-slate-100">
            <span className="absolute inset-y-0 left-0 rounded-r transition-all group-hover:brightness-90" style={{ width: `${(d.value / max) * 100}%`, background: color, minWidth: d.value ? 4 : 0 }} />
          </span>
          <span className="w-8 text-right font-medium tabular-nums text-slate-900">{d.value}</span>
        </li>
      ))}
    </ul>
  );
}

/** Vertical stacked bars (e.g. leave requests per month by status) with hover tooltip. */
export function StackedBarChart({ data, series, height = 180 }) {
  const [hover, setHover] = useState(null);
  const totals = data.map((d) => series.reduce((s, k) => s + (d[k.key] || 0), 0));
  const raw = Math.max(1, ...totals);
  const max = raw <= 1 ? 2 : Math.ceil(raw / 2) * 2; // even max so the midpoint tick is a whole number
  const ticks = [max, max / 2, 0];
  return (
    <div className="relative">
      <div className="flex gap-2">
        <div className="flex flex-col justify-between pb-6 text-right text-[11px] tabular-nums text-slate-400" style={{ height }}>
          {ticks.map((t) => <span key={t} className="-translate-y-1/2 first:translate-y-0 last:translate-y-0">{t}</span>)}
        </div>
        <div className="relative flex-1">
          <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col justify-between" style={{ height: height - 24 }}>
            {ticks.map((t) => <div key={t} className="border-t border-dashed border-slate-100 last:border-solid last:border-slate-200" />)}
          </div>
          <div className="relative flex items-end justify-around gap-2" style={{ height: height - 24 }}>
            {data.map((d, i) => (
              <div key={d.label} className="flex h-full flex-1 cursor-default flex-col items-center justify-end"
                onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                <div className="flex w-full max-w-[36px] flex-col-reverse gap-[2px]">
                  {series.map((s) => d[s.key] > 0 && (
                    <div key={s.key} className="w-full first:rounded-b-none last:rounded-t" style={{ height: ((d[s.key] / max) * (height - 24)) - 2, background: s.color, opacity: hover === null || hover === i ? 1 : 0.45 }} />
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="flex justify-around gap-2 pt-2 text-[11px] text-slate-500">
            {data.map((d) => <span key={d.label} className="flex-1 text-center">{d.label}</span>)}
          </div>
          {hover !== null && (
            <div className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg"
              style={{ left: `${((hover + 0.5) / data.length) * 100}%` }}>
              <p className="mb-1 font-semibold text-slate-900">{data[hover].label} · {totals[hover]} total</p>
              {series.map((s) => (
                <p key={s.key} className="flex items-center gap-1.5 text-slate-600">
                  <span className="h-2 w-2 rounded-sm" style={{ background: s.color }} />{s.label}: <span className="font-medium text-slate-900 tabular-nums">{data[hover][s.key] || 0}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function DataTable({ columns, rows }) {
  return (
    <table className="w-full text-sm">
      <thead><tr className="border-b border-slate-200 text-left text-xs text-slate-500">{columns.map((c) => <th key={c.key} className="py-2 font-medium">{c.label}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i} className="border-b border-slate-100 last:border-0">{columns.map((c) => <td key={c.key} className="py-2 tabular-nums text-slate-700">{r[c.key]}</td>)}</tr>)}</tbody>
    </table>
  );
}
