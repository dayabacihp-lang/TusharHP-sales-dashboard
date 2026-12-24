import React, { useState } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, CalendarRange, TrendingUp, ArrowRightLeft } from 'lucide-react';
import type { MonthlyTrendPoint } from '../lib/metrics';
import { computeYtdSummary } from '../lib/metrics';
import { KpiCard } from './KpiCard';
import { useIsMobile } from '../lib/useIsMobile';
import {
  formatBdtCompact,
  formatBdtFull,
  formatMonthLabel,
  formatNumberCompact,
  formatSignedPct,
} from '../lib/formatters';

interface HistoryTabProps {
  trend: MonthlyTrendPoint[];
  priorFullNsi: number | null;
  priorMtdProratedNsi: number | null;
  priorMonthYearMonth: string | null;
  currentSalesNsi: number;
  currentCombinedNsi: number;
  daysElapsed: number;
  filterSummary: string;
}

export const HistoryTab: React.FC<HistoryTabProps> = ({
  trend,
  priorFullNsi,
  priorMtdProratedNsi,
  priorMonthYearMonth,
  currentSalesNsi,
  currentCombinedNsi,
  daysElapsed,
  filterSummary,
}) => {
  const [ytdMode, setYtdMode] = useState<'FY' | 'CY'>('FY');
  const isMobile = useIsMobile();
  const ytd = computeYtdSummary(trend, ytdMode);

  const closedMonths = trend.filter((p) => !p.isCurrentMtd);
  const latestClosed = closedMonths[closedMonths.length - 1];
  const momVsPriorMtd =
    priorMtdProratedNsi !== null && priorMtdProratedNsi > 0
      ? (currentSalesNsi - priorMtdProratedNsi) / priorMtdProratedNsi
      : null;
  const combVsPriorMtd =
    priorMtdProratedNsi !== null && priorMtdProratedNsi > 0
      ? (currentCombinedNsi - priorMtdProratedNsi) / priorMtdProratedNsi
      : null;

  const chartData = trend.map((p) => ({
    label: p.shortLabel,
    yearMonth: p.yearMonth,
    Sales: Math.round(p.nsi),
    Undelivered: p.isCurrentMtd ? Math.round(p.undeliveredNsi ?? 0) : 0,
    MoM: p.momGrowthPct !== null ? Number((p.momGrowthPct * 100).toFixed(1)) : null,
    isCurrentMtd: p.isCurrentMtd,
  }));

  return (
    <div className="space-y-5">
      {/* Header + FY/CY toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Historical Performance & MoM Growth ({filterSummary})
          </h2>
          <p className="text-xs text-slate-500">
            Aggregated across <code className="rounded bg-slate-200/70 px-1">Sales Data_July&apos;2025 to Nov&apos;2026/</code> ({closedMonths.length} closed months) + current MTD*
          </p>
        </div>
        <div className="inline-flex max-w-full rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
          <button
            onClick={() => setYtdMode('FY')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
              ytdMode === 'FY' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            FY YTD (Jul–Jun)
          </button>
          <button
            onClick={() => setYtdMode('CY')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
              ytdMode === 'CY' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            CY YTD (Jan–Dec)
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title={`${ytd.label} Total NSI`}
          value={formatBdtCompact(ytd.ytdNsi)}
          accent="blue"
          icon={<CalendarRange className="h-4 w-4" />}
          subtitle={`${ytd.monthsCount} closed months · QTY: ${formatNumberCompact(ytd.ytdQty)}`}
          footer={
            <span>Avg monthly NSI: <strong className="text-slate-800">{formatBdtCompact(ytd.avgMonthlyNsi)}</strong></span>
          }
        />

        <KpiCard
          title="Best Closed Month"
          value={ytd.bestMonth ? formatBdtCompact(ytd.bestMonth.nsi) : '—'}
          accent="emerald"
          icon={<Award className="h-4 w-4" />}
          subtitle={ytd.bestMonth ? formatMonthLabel(ytd.bestMonth.yearMonth) : 'No history'}
          footer={
            ytd.bestMonth ? (
              <span>QTY: <strong className="text-slate-800">{formatNumberCompact(ytd.bestMonth.qty)}</strong></span>
            ) : undefined
          }
        />

        <KpiCard
          title="Latest Closed MoM Growth"
          value={latestClosed ? formatSignedPct(latestClosed.momGrowthPct) : '—'}
          accent={
            latestClosed?.momGrowthPct !== null && (latestClosed?.momGrowthPct ?? 0) >= 0
              ? 'emerald'
              : 'rose'
          }
          icon={<TrendingUp className="h-4 w-4" />}
          subtitle={
            latestClosed
              ? `${formatMonthLabel(latestClosed.yearMonth)}: ${formatBdtCompact(latestClosed.nsi)}`
              : ''
          }
          footer={<span>Compared against immediately preceding closed month</span>}
        />

        <KpiCard
          title={`vs Prior MTD (Day ${daysElapsed})`}
          value={formatSignedPct(momVsPriorMtd)}
          accent={momVsPriorMtd !== null && momVsPriorMtd >= 0 ? 'emerald' : 'amber'}
          icon={<ArrowRightLeft className="h-4 w-4" />}
          badge={
            combVsPriorMtd !== null
              ? {
                  text: `Comb ${formatSignedPct(combVsPriorMtd)}`,
                  tone: combVsPriorMtd >= 0 ? 'positive' : 'warning',
                }
              : undefined
          }
          subtitle={
            priorMonthYearMonth && priorMtdProratedNsi !== null
              ? `${formatMonthLabel(priorMonthYearMonth)} Day ${daysElapsed}: ${formatBdtCompact(priorMtdProratedNsi)}`
              : 'No prior month data'
          }
          footer={
            priorFullNsi !== null ? (
              <span>Prior full month NSI: <strong className="text-slate-800">{formatBdtCompact(priorFullNsi)}</strong></span>
            ) : undefined
          }
        />
      </div>

      {/* 17-Month Trend + MoM Line */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Monthly NSI Trend & MoM Growth %
            </h3>
            <p className="text-xs text-slate-500">
              Closed monthly Net Sales Income with asterisk (*) marking current MTD Actual + Undelivered collaboration (MoM* uses Projected EOM)
            </p>
          </div>
        </div>
        <div className="h-[300px] sm:h-[360px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 10, right: isMobile ? 4 : 16, left: 0, bottom: 10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: '#475569' }}
                tickLine={false}
                axisLine={{ stroke: '#e2e8f0' }}
                angle={-25}
                textAnchor="end"
                height={48}
              />
              <YAxis
                yAxisId="left"
                tickFormatter={(v) => formatBdtCompact(Number(v)).replace('৳', '')}
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickLine={false}
                axisLine={false}
                width={isMobile ? 44 : 58}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                hide={isMobile}
                tickFormatter={(v) => `${v}%`}
                tick={{ fontSize: 11, fill: '#059669' }}
                tickLine={false}
                axisLine={false}
                width={48}
              />
              <ReferenceLine yAxisId="right" y={0} stroke="#cbd5e1" strokeDasharray="3 3" />
              <Tooltip
                formatter={(value: unknown, name: string) => {
                  if (name.includes('MoM')) return [`${Number(value) > 0 ? '+' : ''}${Number(value).toFixed(1)}%`, name];
                  return [formatBdtFull(Number(value)), name];
                }}
                contentStyle={{
                  borderRadius: 10,
                  border: '1px solid #e2e8f0',
                  boxShadow: '0 8px 24px rgba(15,23,42,0.08)',
                  fontSize: 12,
                }}
              />
              <Legend wrapperStyle={{ fontSize: 11, paddingTop: 4 }} />
              <Bar yAxisId="left" dataKey="Sales" stackId="a" name="Sales NSI" fill="#1e40af" radius={[3, 3, 0, 0]} maxBarSize={32} />
              <Bar yAxisId="left" dataKey="Undelivered" stackId="a" name="Undelivered NSI (MTD)" fill="#f59e0b" radius={[3, 3, 0, 0]} maxBarSize={32} />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="MoM"
                name="MoM Growth %"
                stroke="#059669"
                strokeWidth={2.25}
                dot={{ r: 3, fill: '#059669' }}
                connectNulls
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Monthly Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-card overflow-hidden">
        <div className="border-b border-slate-100 px-4 py-3">
          <h3 className="text-sm font-bold text-slate-900">Monthly Summary Ledger</h3>
          <p className="text-xs text-slate-500">All values respect the active Party, Brand, and SKU filters</p>
        </div>
        <div className="overflow-auto bi-scroll max-h-[380px]">
          <table className="min-w-full border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 text-left font-semibold uppercase tracking-wider text-[10px]">Month</th>
                <th className="px-3 py-2.5 text-left font-semibold uppercase tracking-wider text-[10px]">FY</th>
                <th className="px-3 py-2.5 text-right font-semibold uppercase tracking-wider text-[10px]">Sales QTY</th>
                <th className="px-3 py-2.5 text-right font-semibold uppercase tracking-wider text-[10px]">Sales NSI</th>
                <th className="px-3 py-2.5 text-right font-semibold uppercase tracking-wider text-[10px]">Sales TP / Net</th>
                <th className="px-3 py-2.5 text-right font-semibold uppercase tracking-wider text-[10px]">Undelivered NSI</th>
                <th className="px-4 py-2.5 text-right font-semibold uppercase tracking-wider text-[10px]">MoM Growth %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {[...trend].reverse().map((p) => (
                <tr key={p.yearMonth} className={p.isCurrentMtd ? 'bg-blue-50/40 font-semibold' : 'hover:bg-slate-50'}>
                  <td className="px-4 py-2.5 text-slate-900">
                    {formatMonthLabel(p.yearMonth)}
                    {p.isCurrentMtd && (
                      <span className="ml-2 rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-700">
                        MTD
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-slate-500">{p.fyLabel}</td>
                  <td className="px-3 py-2.5 text-right text-slate-700">{formatNumberCompact(p.qty)}</td>
                  <td className="px-3 py-2.5 text-right text-slate-900 font-medium">{formatBdtCompact(p.nsi)}</td>
                  <td className="px-3 py-2.5 text-right text-slate-500">{formatBdtCompact(p.tp)}</td>
                  <td className="px-3 py-2.5 text-right text-amber-700">
                    {p.isCurrentMtd && p.undeliveredNsi ? formatBdtCompact(p.undeliveredNsi) : '—'}
                  </td>
                  <td
                    className={`px-4 py-2.5 text-right font-semibold ${
                      p.momGrowthPct === null
                        ? 'text-slate-400'
                        : p.momGrowthPct >= 0
                          ? 'text-emerald-600'
                          : 'text-rose-600'
                    }`}
                  >
                    {formatSignedPct(p.momGrowthPct)}
                    {p.isCurrentMtd && <span className="ml-1 text-[10px] font-normal text-slate-400">(Proj.)</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
