import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DimensionBreakdownRow, TimePaceContext } from '../types/data';
import { BreakdownTable } from './BreakdownTable';
import { formatBdtCompact, formatPct, formatSignedPp } from '../lib/formatters';
import { useIsMobile } from '../lib/useIsMobile';

interface PartiesTabProps {
  rows: DimensionBreakdownRow[];
  pace: TimePaceContext;
  onSelectParty: (party: string) => void;
}

export const PartiesTab: React.FC<PartiesTabProps> = ({ rows, pace, onSelectParty }) => {
  const isMobile = useIsMobile();
  const nameLimit = isMobile ? 12 : 18;
  const targetedRows = rows
    .filter((r) => r.targetNsi > 0 && r.paceVarianceCombinedPct !== null)
    .slice(0, 12)
    .map((r) => ({
      name: r.label.length > nameLimit ? `${r.label.slice(0, nameLimit - 1)}…` : r.label,
      fullName: r.label,
      variancePp: Number(((r.paceVarianceCombinedPct ?? 0) * 100).toFixed(1)),
      combinedPct: r.combinedAchPct ?? 0,
      targetNsi: r.targetNsi,
      totalExpectedNsi: r.totalExpectedNsi,
    }))
    .sort((a, b) => b.variancePp - a.variancePp);

  return (
    <div className="space-y-5">
      {/* Pace Variance Diverging Bar Chart */}
      {targetedRows.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Key Accounts Pace Variance vs Time-Elapsed ({formatPct(pace.timeElapsedPct)})
              </h3>
              <p className="text-xs text-slate-500">
                Percentage points ahead (+) or behind (−) linear pace based on Combined Ach % (Sales + Undelivered)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> On Pace (≥ 0 pp)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" /> Watch (-10 to 0 pp)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" /> Behind (&lt; -10 pp)
              </span>
            </div>
          </div>

          <div className="h-[340px] sm:h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={targetedRows}
                layout="vertical"
                margin={{ top: 5, right: isMobile ? 12 : 24, left: isMobile ? 0 : 10, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={(v) => `${v > 0 ? '+' : ''}${v} pp`}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickLine={false}
                  axisLine={{ stroke: '#e2e8f0' }}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={isMobile ? 88 : 132}
                  tick={{ fontSize: 11, fill: '#334155', fontWeight: 500 }}
                  tickLine={false}
                  axisLine={false}
                />
                <ReferenceLine x={0} stroke="#334155" strokeWidth={1.5} />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const p = payload[0].payload as {
                      fullName: string;
                      variancePp: number;
                      combinedPct: number;
                      targetNsi: number;
                      totalExpectedNsi: number;
                    };
                    return (
                      <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
                        <div className="font-semibold text-slate-900">{p.fullName}</div>
                        <div className="mt-1 text-slate-600 tabular-nums">
                          Pace Variance:{' '}
                          <strong className={p.variancePp >= 0 ? 'text-emerald-600' : p.variancePp >= -10 ? 'text-amber-600' : 'text-rose-600'}>
                            {p.variancePp > 0 ? '+' : ''}
                            {p.variancePp.toFixed(1)} pp
                          </strong>
                        </div>
                        <div className="text-slate-500 tabular-nums">
                          Combined: {formatPct(p.combinedPct)} ({formatBdtCompact(p.totalExpectedNsi)} / {formatBdtCompact(p.targetNsi)})
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="variancePp" radius={[0, 4, 4, 0]} barSize={18}>
                  {targetedRows.map((entry, idx) => (
                    <Cell
                      key={idx}
                      fill={
                        entry.variancePp >= 0
                          ? '#10b981'
                          : entry.variancePp >= -10
                            ? '#f59e0b'
                            : '#f43f5e'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Summary strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-card">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Active Accounts</div>
          <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">{rows.length}</div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">On Pace</div>
          <div className="mt-1 text-xl font-bold text-emerald-700 tabular-nums">
            {rows.filter((r) => r.status === 'on_pace').length}
          </div>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/50 px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">Watch</div>
          <div className="mt-1 text-xl font-bold text-amber-700 tabular-nums">
            {rows.filter((r) => r.status === 'watch').length}
          </div>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50/50 px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-rose-700">Behind Pace</div>
          <div className="mt-1 text-xl font-bold text-rose-700 tabular-nums">
            {rows.filter((r) => r.status === 'behind').length}
          </div>
        </div>
      </div>

      {/* Full Party Table */}
      <BreakdownTable
        title="All Key Accounts — Sales, Undelivered & Target Time-Pass"
        subtitle={`Time-Elapsed: ${formatPct(pace.timeElapsedPct)} · ${formatSignedPp(0)} = exact linear pace. Click any row to cross-filter.`}
        rows={rows}
        dimensionLabel="Party Name"
        onSelectRow={onSelectParty}
        exportName={`key-accounts-parties-${pace.yearMonth}.csv`}
      />
    </div>
  );
};
