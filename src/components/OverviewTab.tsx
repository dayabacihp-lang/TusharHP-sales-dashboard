import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Layers,
  PackageCheck,
  Target,
  TrendingUp,
} from 'lucide-react';
import type {
  CollaborationMetrics,
  DailyHistorySnapshot,
  DimensionBreakdownRow,
  SalesLineItem,
  TusharPerformanceSnapshot,
  TimePaceContext,
} from '../types/data';
import {
  formatBdtCompact,
  formatBdtFull,
  formatNumberFull,
  formatPct,
  formatSignedPct,
} from '../lib/formatters';
import { PaceBar } from './PaceBar';
import { useIsMobile } from '../lib/useIsMobile';
import { KpiCard } from './KpiCard';
import { BreakdownTable } from './BreakdownTable';
import { TusharPerformanceBar } from './TusharPerformanceBar';

interface OverviewTabProps {
  metrics: CollaborationMetrics;
  pace: TimePaceContext;
  dailyHistory: DailyHistorySnapshot | null;
  tusharPerformance?: TusharPerformanceSnapshot;
  salesRows: SalesLineItem[];
  partyRows: DimensionBreakdownRow[];
  onSelectParty: (party: string) => void;
}

const TARGET_SOURCE_LABEL: Record<CollaborationMetrics['targetSource'], string> = {
  exact: 'Account Wise',
  party_wildcard: 'Party=ALL',
  brand_wildcard: 'Brand=ALL',
  global_all: 'Account Wise Total',
  aggregated: 'Sum of Targets',
  none: 'No Target',
};

export const OverviewTab: React.FC<OverviewTabProps> = ({
  metrics,
  pace,
  dailyHistory,
  tusharPerformance,
  salesRows,
  partyRows,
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
  const lastRecordedDate =
    Object.entries(dailyHistory?.days ?? {})
      .filter(
        ([date, day]) =>
          date <= pace.asOfDate &&
          [day.salesDaily, day.undeliveredDaily].some(
            (totals) => totals && (totals.nsi !== 0 || totals.tp !== 0 || totals.qty !== 0)
          )
      )
      .map(([date]) => date)
      .sort()
      .pop() ?? pace.asOfDate;
  const dailyChart = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(`${lastRecordedDate}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() - 6 + index);
    const isoDate = date.toISOString().slice(0, 10);
    const historyDay = dailyHistory?.days[isoDate];
    const weekday = date.toLocaleDateString('en-US', {
      weekday: 'short',
      timeZone: 'UTC',
    });
    return {
      date: isoDate,
      label: `${weekday} ${Number(isoDate.slice(8, 10))}`,
      sales: historyDay?.salesDaily?.nsi ?? 0,
      salesQty: historyDay?.salesDaily?.qty ?? 0,
      salesTp: historyDay?.salesDaily?.tp ?? 0,
      undelivered: historyDay?.undeliveredDaily?.nsi ?? 0,
      undeliveredQty: historyDay?.undeliveredDaily?.qty ?? 0,
      undeliveredTp: historyDay?.undeliveredDaily?.tp ?? 0,
    };
  });
  const lastDay = dailyChart[dailyChart.length - 1];
  const averageDailySales = dailyChart.reduce((total, day) => total + day.sales, 0) / dailyChart.length;
  const averageDailyUndelivered =
    dailyChart.reduce((total, day) => total + day.undelivered, 0) / dailyChart.length;
  const lastDayVsAverage =
    averageDailySales > 0 ? lastDay.sales / averageDailySales - 1 : null;

  const formatDailyBdt = (value: number) => {
    const abs = Math.abs(value);
    const sign = value < 0 ? '-' : '';
    if (abs >= 1e7) return `${sign}${(abs / 1e7).toFixed(2)} Cr`;
    if (abs >= 1e5) return `${sign}${(abs / 1e5).toFixed(2)} L`;
    return `${sign}${Math.round(abs).toLocaleString('en-IN')}`;
  };

  let carryoverShortfall = 0;
  const weeklyChart = Array.from({ length: 4 }, (_, index) => {
    const startDay = index * 7 + 1;
    const endDay = index === 3 ? pace.totalDaysInMonth : startDay + 6;
    const baseTarget = metrics.targetNsi / 4;
    const weekCarryover = carryoverShortfall;
    const effectiveTarget = baseTarget + weekCarryover;
    const achievement = salesRows.reduce(
      (total, row) =>
        row.yearMonth === pace.yearMonth && row.day >= startDay && row.day <= endDay
          ? total + row.nsi
          : total,
      0
    );
    const shortfall = Math.max(0, effectiveTarget - achievement);
    carryoverShortfall = shortfall;
    return {
      week: `Week ${index + 1}`,
      baseTarget,
      carryoverShortfall: weekCarryover,
      effectiveTarget,
      achievement,
      shortfall,
    };
  });

  return (
    <div className="space-y-5">
      {/* Hero Target Time-Pass Bar */}
      <PaceBar metrics={metrics} pace={pace} />
      {tusharPerformance && (
        <TusharPerformanceBar performance={tusharPerformance} pace={pace} />
      )}

      {/* Row 1: Separate MTD Tracking & Combined Collaboration */}
      <div className="grid grid-cols-2 gap-2 sm:gap-4 xl:grid-cols-4">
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
          subtitle={`QTY: ${formatNumberFull(metrics.undeliveredQty)} · TP: ${formatBdtCompact(metrics.undeliveredTp)}`}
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
            metrics.targetNsi > 0
              ? 'Source: Account Wise Tgt Vs Ach'
              : 'Add targets to Account Wise Tgt Vs Ach'
          }
          footer={
            <span>
              Gap after Undel.:{' '}
              <strong className="text-slate-800">{formatBdtCompact(metrics.gapAfterUndelivered)}</strong>
            </span>
          }
        />
      </div>

      {/* Last 7 Days Sales & Undelivered Performance */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-card">
        <div className="mb-3">
          <h3 className="text-sm font-bold text-slate-900">
            Last 7 Days Sales &amp; Undelivered Performance
          </h3>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
          <div className="min-w-0 rounded-lg border border-blue-100 bg-blue-50/50 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Last Day Sales
            </p>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-1">
              <strong className="text-base font-bold tabular-nums text-slate-900">
                {formatDailyBdt(lastDay.sales)}
              </strong>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                  lastDayVsAverage === null
                    ? 'bg-slate-100 text-slate-500'
                    : lastDayVsAverage >= 0
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-rose-100 text-rose-700'
                }`}
              >
                {lastDayVsAverage === null ? '— vs avg' : `${formatSignedPct(lastDayVsAverage)} vs avg`}
              </span>
            </div>
            <p className="mt-1 text-[10px] text-slate-500 tabular-nums">
              {lastDay.date} · QTY {formatNumberFull(lastDay.salesQty)} · TP {formatDailyBdt(lastDay.salesTp)}
            </p>
          </div>
          <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              7-Day Avg Sales
            </p>
            <strong className="mt-1 block text-base font-bold tabular-nums text-slate-900">
              {formatDailyBdt(averageDailySales)}
            </strong>
            <p className="mt-1 text-[10px] text-slate-500">/ day</p>
          </div>
          <div className="min-w-0 rounded-lg border border-amber-100 bg-amber-50/50 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Last Day Undelivered
            </p>
            <strong className="mt-1 block text-base font-bold tabular-nums text-slate-900">
              {formatDailyBdt(lastDay.undelivered)}
            </strong>
            <p className="mt-1 text-[10px] text-slate-500 tabular-nums">
              QTY {formatNumberFull(lastDay.undeliveredQty)} · TP {formatDailyBdt(lastDay.undeliveredTp)}
            </p>
          </div>
          <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              7-Day Avg Undelivered
            </p>
            <strong className="mt-1 block text-base font-bold tabular-nums text-slate-900">
              {formatDailyBdt(averageDailyUndelivered)}
            </strong>
            <p className="mt-1 text-[10px] text-slate-500">/ day</p>
          </div>
        </div>
        <div className="mt-4 h-[245px] w-full sm:h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dailyChart} margin={{ top: 22, right: 8, left: 0, bottom: 0 }} barGap={4}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: '#64748b' }}
                tickLine={false}
                axisLine={{ stroke: '#e2e8f0' }}
              />
              <YAxis
                tickFormatter={(value) => formatDailyBdt(Number(value))}
                tick={{ fontSize: 10, fill: '#64748b' }}
                tickLine={false}
                axisLine={false}
                width={isMobile ? 48 : 58}
              />
              <Tooltip
                labelFormatter={(_, payload) => payload?.[0]?.payload?.date ?? ''}
                formatter={(value: unknown, name: string) => [
                  formatDailyBdt(Number(value)),
                  name,
                ]}
                contentStyle={{
                  borderRadius: 10,
                  border: '1px solid #e2e8f0',
                  boxShadow: '0 8px 24px rgba(15,23,42,0.08)',
                  fontSize: 11,
                }}
              />
              <Legend wrapperStyle={{ fontSize: 11, paddingTop: 4 }} />
              <Bar dataKey="sales" name="Sales" fill="#2563eb" radius={[3, 3, 0, 0]}>
                <LabelList
                  dataKey="sales"
                  position="top"
                  formatter={(value: number) => formatDailyBdt(value)}
                  style={{ fill: '#334155', fontSize: 9, fontWeight: 600 }}
                />
              </Bar>
              <Bar dataKey="undelivered" name="Undelivered" fill="#f59e0b" radius={[3, 3, 0, 0]}>
                <LabelList
                  dataKey="undelivered"
                  position="top"
                  formatter={(value: number) => formatDailyBdt(value)}
                  style={{ fill: '#334155', fontSize: 9, fontWeight: 600 }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Weekly Target vs Achievement */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Weekly Target vs Achievement
              </h3>
              <p className="text-xs text-slate-500">
                Base weekly target: {formatBdtCompact(metrics.targetNsi / 4)} · Monthly target:{' '}
                {formatBdtCompact(metrics.targetNsi)}
              </p>
            </div>
          </div>
          <div className="h-[260px] sm:h-[310px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyChart} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="week"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickLine={false}
                  axisLine={{ stroke: '#e2e8f0' }}
                />
                <YAxis
                  tickFormatter={(v) => formatBdtCompact(Number(v))}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickLine={false}
                  axisLine={false}
                  width={isMobile ? 46 : 56}
                />
                <Tooltip
                  content={({ active, payload, label }) => {
                    const point = payload?.[0]?.payload as
                      | (typeof weeklyChart)[number]
                      | undefined;
                    if (!active || !point) return null;
                    const details = [
                      ['Base Target', point.baseTarget],
                      ['Carryover Shortfall', point.carryoverShortfall],
                      ['Effective Target', point.effectiveTarget],
                      ['Achievement', point.achievement],
                      ['Shortfall', point.shortfall],
                    ] as const;
                    return (
                      <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs shadow-lg">
                        <div className="mb-2 font-semibold text-slate-900">{label}</div>
                        {details.map(([name, value]) => (
                          <div key={name} className="flex justify-between gap-5 py-0.5">
                            <span className="text-slate-500">{name}</span>
                            <strong className="tabular-nums text-slate-800">
                              {formatBdtFull(value)}
                            </strong>
                          </div>
                        ))}
                      </div>
                    );
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                <Bar
                  dataKey="effectiveTarget"
                  name="Effective Target"
                  fill="#94a3b8"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="achievement"
                  name="Achievement"
                  fill="#2563eb"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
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
                  tickFormatter={(v) => formatBdtCompact(Number(v))}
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
