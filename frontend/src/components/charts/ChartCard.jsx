import { useState } from 'react';
import { BarChart3, Table2 } from 'lucide-react';
import DataBadge from '../ui/DataBadge.jsx';

/**
 * Wrapper for every chart: title, data-source badge, legend (for 2+ series)
 * and a table view so values never rely on colour alone.
 *
 * legend:  [{ label, color, dashed? }]
 * table:   { columns: [{ key, label, format? }], rows: [...] }
 */
export default function ChartCard({ title, subtitle, source, legend, table, height = 240, children }) {
  const [view, setView] = useState('chart');
  return (
    <section className="chart-card glass" aria-label={title}>
      <header className="chart-head">
        <div>
          <h3 className="chart-title">{title}</h3>
          {subtitle && <p className="chart-sub">{subtitle}</p>}
        </div>
        <div className="chart-tools">
          {source && <DataBadge kind={source} />}
          {table && (
            <button
              className="icon-btn icon-btn-sm"
              onClick={() => setView((v) => (v === 'chart' ? 'table' : 'chart'))}
              aria-label={view === 'chart' ? `Show ${title} as a table` : `Show ${title} as a chart`}
              title={view === 'chart' ? 'Table view' : 'Chart view'}
            >
              {view === 'chart' ? <Table2 size={16} /> : <BarChart3 size={16} />}
            </button>
          )}
        </div>
      </header>

      {legend && legend.length > 1 && view === 'chart' && (
        <ul className="chart-legend">
          {legend.map((l) => (
            <li key={l.label}>
              <span
                className={`legend-swatch ${l.dashed ? 'is-dashed' : ''}`}
                style={{ background: l.dashed ? 'none' : l.color, borderColor: l.color }}
                aria-hidden="true"
              />
              {l.label}
            </li>
          ))}
        </ul>
      )}

      {view === 'chart' ? (
        <div className="chart-body" style={{ height }}>
          {children}
        </div>
      ) : (
        <div className="table-wrap chart-table">
          <table className="status-table">
            <thead>
              <tr>
                {table.columns.map((c) => (
                  <th key={c.key} scope="col">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, i) => (
                <tr key={i}>
                  {table.columns.map((c) => (
                    <td key={c.key}>{c.format ? c.format(row[c.key], row) : (row[c.key] ?? '—')}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** Shared tooltip styled to the theme. */
export function ChartTooltip({ active, payload, label, labelFormat, valueFormat }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-label">{labelFormat ? labelFormat(label, payload) : label}</div>
      {payload.map((p) => (
        <div key={p.dataKey} className="chart-tooltip-row">
          <span className="legend-swatch" style={{ background: p.color || p.payload?.fill }} aria-hidden="true" />
          <span>{p.name}</span>
          <strong>{valueFormat ? valueFormat(p.value, p) : p.value}</strong>
        </div>
      ))}
    </div>
  );
}
