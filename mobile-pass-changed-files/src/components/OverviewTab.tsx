import React from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  CalendarClock,
  Layers,
  PackageCheck,
  Target,
  TrendingUp,
  Gauge,
  Zap,
} from 'lucide-react';
import type {
  CollaborationMetrics,
  DimensionBreakdownRow,
  TimePaceContext,
} from '../types/data';
import {
  formatBdtCompact,
  formatBdtFull,
  formatNumberFull,
  formatPct,
  formatSignedPp,
} from '../lib/formatters';
import { PaceBar } from './PaceBar';
import { useIsMobile } from '../lib/useIsMobile';
import { KpiCard } from './KpiCard';
import { BreakdownTable } from './BreakdownTable';

interface OverviewTabProps {
  metrics: CollaborationMetrics;
  pace: TimePaceContext;
  paceCurve: Array<{
    day: number;
    label: string;
    actualCumNsi: number | null;
    combinedPointNsi: number | null;
    targetPaceNsi: number;
    priorCumNsi: number | null;
  }>;
  partyRows: DimensionBreakdownRow[];
  priorMonthLabel: string | null;
  isGlobalView: boolean;
  onSelectParty: (party: string) => void;
}

const TARGET_SOURCE_LABEL: Record<CollaborationMetrics['targetSource'], string> = {
  exact: 'Exact Match',
  party_wildcard: 'Party=ALL',
  brand_wildcard: 'Brand=ALL',
  global_all: 'ALL Wildcard',
  aggregated: 'Sum of Targets',
  none: 'No Target',
};

export const OverviewTab: React.FC<OverviewTabProps> = ({
  metrics,
  pace,
  paceCurve,
  partyRows,
  priorMonthLabel,
  isGlobalView,
  onSelectParty,
}) => {
  const isMobile = useIsMobile();
  const nameLimit = isMobile ? 11 : 16;
  const topAccountsChart = partyRows.slice(0, 8).map((r) => ({
    name: r.label.length > nameLimit ? `${r.label.slice(0, nameLimit - 1)}…` : r.label,
    fullName: r.label,
    Sales: Math.round(r.salesNsi),
    Undelivered: Math.round(r.undeliveredNsi),
    Target: Math.round(r.targetNsi),
  }));

  const combinedPoint = paceCurve.find((p) => p.combinedPointNsi !== null);

  return (
    <div className="space-y-5">
      {/* Hero Target Time-Pace Bar */}
      <PaceBar metrics={metrics} pace={pace} />

      {/* Row 1: Separate MTD Tracking & Combined Collaboration */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Sales Till Date (NSI)"
          value={formatBdtCompact(metrics.salesNsi)}
          accent="blue"
          icon={<TrendingUp className="h-4 w-4" />}
          badge={
            metrics.actualAchPct !== null
              ? { text: `${formatPct(metrics.actualAchPct)} Ach`, tone: 'info' }
              : undefined
          }
          subtitle={`QTY: ${formatNumberFull(metrics.salesQty)} · TP: ${formatBdtCompact(metrics.salesTp)}`}
          footer={
            <span>
              Net of Credit Notes: <strong className="text-rose-600">{formatBdtCompact(metrics.creditNoteNsi)}</strong>
            </span>
          }
        />

        <KpiCard
          title="Undelivered Till Date (NSI)"
          value={formatBdtCompact(metrics.undeliveredNsi)}
          accent="amber"
          icon={<PackageCheck className="h-4 w-4" />}
          badge={
            metrics.undeliveredPct !== null
              ? { text: `${formatPct(metrics.undeliveredPct)} of Tgt`, tone: 'warning' }
              : undefined
          }
          subtitle={`Undelivered QTY: ${formatNumberFull(metrics.undeliveredQty)}`}
          footer={
            <span>
              Committed collaboration value contributing to target
            </span>
          }
        />

        <KpiCard
          title="Total Expected NSI"
          value={formatBdtCompact(metrics.totalExpectedNsi)}
          accent="emerald"
          icon={<Layers className="h-4 w-4" />}
          badge={
            metrics.combinedAchPct !== null
              ? {
                  text: `${formatPct(metrics.combinedAchPct)} Comb.`,
                  tone:
                    metrics.status === 'on_pace'
                      ? 'positive'
                      : metrics.status === 'watch'
                        ? 'warning'
                        : 'negative',
                }
              : undefined
          }
          subtitle={`Sales + Undelivered · QTY: ${formatNumberFull(metrics.totalExpectedQty)}`}
          footer={
            <span>
              Actual <strong className="text-slate-700">{formatBdtCompact(metrics.salesNsi)}</strong> + Undel.{' '}
              <strong className="text-amber-700">{formatBdtCompact(metrics.undeliveredNsi)}</strong>
            </span>
          }
        />

        <KpiCard
          title="Monthly Target (NSI)"
          value={metrics.targetNsi > 0 ? formatBdtCompact(metrics.targetNsi) : 'Not Set'}
          accent="slate"
          icon={<Target className="h-4 w-4" />}
          badge={{ text: TARGET_SOURCE_LABEL[metrics.targetSource], tone: 'neutral' }}
          subtitle={
            metrics.targetQty > 0
              ? `Tgt QTY: ${formatNumberFull(metrics.targetQty)} · Tgt TP: ${formatBdtCompact(metrics.targetTp)}`
              : 'Add targets in Target_Setup.xlsx'
          }
          footer={
            <span>
              Gap after Undel.:{' '}
              <strong className="text-slate-800">{formatBdtCompact(metrics.gapAfterUndelivered)}</strong>
            </span>
          }
        />
      </div>

      {/* Row 2: Time-Pace, Projection & RDR */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Pace Variance (vs Time)"
          value={formatSignedPp(metrics.paceVarianceCombinedPct)}
          accent={
            metrics.paceVarianceCombinedPct === null
              ? 'slate'
              : metrics.paceVarianceCombinedPct >= 0
                ? 'emerald'
                : 'rose'
          }
          icon={<Gauge className="h-4 w-4" />}
          badge={{ text: `${formatPct(pace.timeElapsedPct)} Elapsed`, tone: 'neutral' }}
          subtitle={`Combined Ach vs Day ${pace.daysElapsed}/${pace.totalDaysInMonth}`}
          footer={
            <span>
              Actual-only variance:{' '}
              <strong
                className={
                  metrics.paceVarianceActualPct !== null && metrics.paceVarianceActualPct >= 0
                    ? 'text-emerald-600'
                    : 'text-rose-600'
                }
              >
                {formatSignedPp(metrics.paceVarianceActualPct)}
              </strong>
            </span>
          }
        />

        <KpiCard
          title="Projected EOM NSI"
          value={formatBdtCompact(metrics.projectedEomCombinedNsi)}
          accent="indigo"
          icon={<Activity className="h-4 w-4" />}
          badge={
            metrics.projectedEomAchPct !== null
              ? {
                  text: `${formatPct(metrics.projectedEomAchPct)} of Tgt`,
                  tone: metrics.projectedEomAchPct >= 1 ? 'positive' : 'warning',
                }
              : undefined
          }
          subtitle={`Based on Combined run rate / day`}
          footer={
            <span>
              Actual-only EOM:{' '}
              <strong className="text-slate-800">
                {formatBdtCompact(metrics.projectedEomActualNsi)}
              </strong>
            </span>
          }
        />

        <KpiCard
          title="RDR · Before Undelivered"
          value={
            metrics.rdrBeforeUndelivered !== null
              ? `${formatBdtCompact(metrics.rdrBeforeUndelivered)}/d`
              : '—'
          }
          accent="rose"
          icon={<CalendarClock className="h-4 w-4" />}
          subtitle={`Gap ${formatBdtCompact(metrics.gapBeforeUndelivered)} ÷ ${pace.daysRemaining}d left`}
          footer={
            <span>
              Current billed rate:{' '}
              <strong className="text-slate-800">
                {formatBdtCompact(metrics.currentDailyRunRate)}/d
              </strong>
            </span>
          }
        />

        <KpiCard
          title="RDR · After Undelivered"
          value={
            metrics.rdrAfterUndelivered !== null
              ? `${formatBdtCompact(metrics.rdrAfterUndelivered)}/d`
              : '—'
          }
          accent="emerald"
          icon={<Zap className="h-4 w-4" />}
          badge={
            metrics.rdrBeforeUndelivered !== null &&
            metrics.rdrAfterUndelivered !== null &&
            metrics.rdrBeforeUndelivered > metrics.rdrAfterUndelivered
              ? {
                  text: `-${formatBdtCompact(
                    metrics.rdrBeforeUndelivered - metrics.rdrAfterUndelivered
                  )}/d`,
                  tone: 'positive',
                }
              : undefined
          }
          subtitle={`Gap ${formatBdtCompact(metrics.gapAfterUndelivered)} ÷ ${pace.daysRemaining}d left`}
          footer={
            <span>Required daily pace after committed undelivered</span>
          }
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Daily Cumulative Pace Chart */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Cumulative MTD Sales vs Target Time-Pace
              </h3>
              <p className="text-xs text-slate-500">
                Day-by-day trajectory with combined point (Actual + Undelivered) at Day {pace.daysElapsed}
              </p>
            </div>
            {priorMonthLabel && isGlobalView && (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                Compared vs {priorMonthLabel}
              </span>
            )}
          </div>
          <div className="h-[260px] sm:h-[310px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={paceCurve} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="actualGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563eb" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickLine={false}
                  axisLine={{ stroke: '#e2e8f0' }}
                  interval={isMobile ? 4 : 2}
                />
                <YAxis
                  tickFormatter={(v) => formatBdtCompact(Number(v)).replace('৳', '')}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickLine={false}
                  axisLine={false}
                  width={isMobile ? 46 : 56}
                />
                <Tooltip
                  formatter={(value: unknown, name: string) => [
                    formatBdtFull(Number(value)),
                    name,
                  ]}
                  contentStyle={{
                    borderRadius: 10,
                    border: '1px solid #e2e8f0',
                    boxShadow: '0 8px 24px rgba(15,23,42,0.08)',
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                {metrics.targetNsi > 0 && (
                  <Line
                    type="linear"
                    dataKey="targetPaceNsi"
                    name="Linear Target Pace"
                    stroke="#64748b"
                    strokeDasharray="5 4"
                    strokeWidth={2}
                    dot={false}
                  />
                )}
                {isGlobalView && priorMonthLabel && (
                  <Line
                    type="monotone"
                    dataKey="priorCumNsi"
                    name={`${priorMonthLabel} Cumulative`}
                    stroke="#94a3b8"
                    strokeDasharray="2 3"
                    strokeWidth={1.75}
                    dot={false}
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="actualCumNsi"
                  name="Sales Till Date (Cum.)"
                  stroke="#2563eb"
                  strokeWidth={2.5}
                  fill="url(#actualGrad)"
                  connectNulls={false}
                />
                {combinedPoint && combinedPoint.combinedPointNsi !== null && (
                  <ReferenceDot
                    x={combinedPoint.label}
                    y={combinedPoint.combinedPointNsi}
                    r={6}
                    fill="#f59e0b"
                    stroke="#ffffff"
                    strokeWidth={2}
                    label={{
                      value: `Comb. ${formatBdtCompact(combinedPoint.combinedPointNsi)}`,
                      position: 'top',
                      fill: '#b45309',
                      fontSize: 10,
                      fontWeight: 700,
                    }}
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Top 8 Accounts Stacked Bar */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card lg:col-span-5">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-slate-900">
              Top 8 Key Accounts: Actual vs Undelivered
            </h3>
            <p className="text-xs text-slate-500">
              Sales Till Date + committed Undelivered NSI collaboration
            </p>
          </div>
          <div className="h-[300px] sm:h-[310px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topAccountsChart}
                layout="vertical"
                margin={{ top: 5, right: 16, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={(v) => formatBdtCompact(Number(v)).replace('৳', '')}
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  tickLine={false}
                  axisLine={{ stroke: '#e2e8f0' }}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={isMobile ? 78 : 108}
                  tick={{ fontSize: 11, fill: '#334155', fontWeight: 500 }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  formatter={(value: unknown, name: string) => [
                    formatBdtFull(Number(value)),
                    name,
                  ]}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName ?? ''}
                  contentStyle={{
                    borderRadius: 10,
                    border: '1px solid #e2e8f0',
                    boxShadow: '0 8px 24px rgba(15,23,42,0.08)',
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} />
                <Bar dataKey="Sales" stackId="a" fill="#2563eb" radius={[0, 0, 0, 0]} barSize={16} />
                <Bar
                  dataKey="Undelivered"
                  stackId="a"
                  fill="#f59e0b"
                  radius={[0, 4, 4, 0]}
                  barSize={16}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Top Accounts Performance Matrix */}
      <BreakdownTable
        title="Key Accounts Snapshot (Click any account to filter)"
        subtitle="Combined Sales + Undelivered collaboration metrics against monthly target and time-pace"
        rows={partyRows.slice(0, 15)}
        dimensionLabel="Key Account"
        onSelectRow={onSelectParty}
        exportName={`key-accounts-overview-${pace.yearMonth}.csv`}
        maxHeightClass="max-h-[420px]"
      />
    </div>
  );
};
