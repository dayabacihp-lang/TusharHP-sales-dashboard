import React from 'react';
import type {
  TimePaceContext,
  TusharPerformanceSnapshot,
} from '../types/data';
import { formatBdtCompact, formatNumberFull, formatPct, formatSignedPp } from '../lib/formatters';

interface TusharPerformanceBarProps {
  performance: TusharPerformanceSnapshot;
  pace: TimePaceContext;
}

export const TusharPerformanceBar: React.FC<TusharPerformanceBarProps> = ({
  performance,
  pace,
}) => {
  const { totals } = performance;
  const hasTarget = totals.targetNsi > 0;
  const actualPct = hasTarget ? totals.salesNsi / totals.targetNsi : null;
  const undeliveredPct = hasTarget ? totals.undeliveredNsi / totals.targetNsi : null;
  const combinedPct = hasTarget
    ? (totals.salesNsi + totals.undeliveredNsi) / totals.targetNsi
    : null;
  const paceVariancePct = combinedPct === null ? null : combinedPct - pace.timeElapsedPct;
  const actualWidth = Math.min(100, Math.max(0, (actualPct ?? 0) * 100));
  const undeliveredWidth = Math.min(
    100 - actualWidth,
    Math.max(0, (undeliveredPct ?? 0) * 100)
  );
  const markerPos = Math.min(100, Math.max(0, pace.timeElapsedPct * 100));
  const averageDailySales = totals.salesNsi / pace.daysElapsed;
  const requiredDailyRunRate =
    pace.daysRemaining > 0
      ? Math.max(0, totals.targetNsi - totals.salesNsi - totals.undeliveredNsi) /
        pace.daysRemaining
      : Math.max(0, totals.targetNsi - totals.salesNsi - totals.undeliveredNsi);
  const diagnosticCount =
    performance.diagnostics.unmatchedParties.length +
    performance.diagnostics.noMtdActivityParties.length +
    performance.diagnostics.missingBrandRows.length +
    performance.diagnostics.missingBrandTargets.length +
    Number(performance.diagnostics.missingBrandSheet);

  return (
    <section className="rounded-2xl bg-gradient-to-br from-slate-900 via-brand-900 to-slate-900 p-3 text-white shadow-card-hover sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-blue-200">
            Tushar · Summery Till Date
          </h2>
          <p className="mt-1 text-xs text-slate-300 tabular-nums">
            As of <strong className="text-white">{pace.asOfDate}</strong> ({pace.timeZone}) · Day{' '}
            <strong className="text-white">{pace.daysElapsed}</strong> of{' '}
            <strong className="text-white">{pace.totalDaysInMonth}</strong> ·{' '}
            <strong className="text-white">{pace.daysRemaining}</strong> day
            {pace.daysRemaining === 1 ? '' : 's'} remaining · {performance.assignedPartyCount} assigned
            parties
          </p>
        </div>

        <div className="grid w-full grid-cols-3 gap-2 tabular-nums sm:flex sm:w-auto sm:items-center sm:gap-5">
          <div className="text-right">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Time Elapsed</div>
            <div className="text-base font-bold text-white sm:text-xl">
              {formatPct(pace.timeElapsedPct)}
            </div>
          </div>
          <div className="hidden h-8 w-px bg-white/15 sm:block" />
          <div className="text-right">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Combined Ach</div>
            <div className="text-base font-bold text-sky-300 sm:text-xl">
              {formatPct(combinedPct)}
            </div>
          </div>
          <div className="hidden h-8 w-px bg-white/15 sm:block" />
          <div className="text-right">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Pace Variance</div>
            <div className="text-base font-bold text-white sm:text-xl">
              {formatSignedPp(paceVariancePct)}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-5">
        <div className="relative h-7 w-full rounded-lg bg-white/10 p-1">
          <div className="relative flex h-full w-full overflow-hidden rounded-md">
            <div
              className="flex h-full items-center justify-end bg-gradient-to-r from-blue-500 to-sky-400 pr-1.5 transition-all duration-500"
              style={{ width: `${actualWidth}%` }}
              title={`Sales Till Date: ${formatBdtCompact(totals.salesNsi)} (${formatPct(actualPct)})`}
            />
            <div
              className="flex h-full items-center justify-center bg-gradient-to-r from-amber-400 to-amber-300 transition-all duration-500"
              style={{ width: `${undeliveredWidth}%` }}
              title={`Undelivered Till Date: ${formatBdtCompact(totals.undeliveredNsi)} (${formatPct(undeliveredPct)})`}
            />
          </div>
          <div
            className="pointer-events-none absolute -top-1.5 -bottom-1.5 z-10 w-0.5 bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)]"
            style={{ left: `${markerPos}%` }}
          >
            <div className="absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-slate-900 shadow tabular-nums">
              Pace {formatPct(pace.timeElapsedPct)}
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300 tabular-nums">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <span>
              <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-sky-400" />
              Sales: <strong className="text-white">{formatBdtCompact(totals.salesNsi)}</strong>{' '}
              ({formatPct(actualPct)}) · QTY {formatNumberFull(totals.salesQty)} · TP{' '}
              {formatBdtCompact(totals.salesTp)}
            </span>
            <span>
              <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-amber-400" />
              Undelivered:{' '}
              <strong className="text-white">{formatBdtCompact(totals.undeliveredNsi)}</strong> ·
              QTY {formatNumberFull(totals.undeliveredQty)} · TP{' '}
              {formatBdtCompact(totals.undeliveredTp)}
            </span>
          </div>
          <div>
            Target: <strong className="text-white">{formatBdtCompact(totals.targetNsi)}</strong>
          </div>
        </div>

        <div className="mt-2 flex flex-wrap justify-between gap-x-5 gap-y-1 text-[11px] text-slate-300 tabular-nums">
          <span>
            Avg daily sales: <strong className="text-white">{formatBdtCompact(averageDailySales)}</strong>
          </span>
          <span>
            Required daily run rate:{' '}
            <strong className="text-white">{formatBdtCompact(requiredDailyRunRate)}</strong>
          </span>
        </div>

        <details className="mt-3 rounded-lg border border-white/10 bg-white/5">
          <summary className="cursor-pointer px-3 py-2 text-xs font-semibold text-blue-100">
            Brand-wise targets and achievement ({performance.brandWiseTargets.length})
          </summary>
          <div className="max-h-64 overflow-auto border-t border-white/10">
            <table className="w-full min-w-[620px] text-left text-[11px] tabular-nums">
              <thead className="sticky top-0 bg-slate-900 text-slate-300">
                <tr>
                  <th className="px-3 py-2 font-semibold">Brand</th>
                  <th className="px-3 py-2 text-right font-semibold">Target</th>
                  <th className="px-3 py-2 text-right font-semibold">Sales NSI</th>
                  <th className="px-3 py-2 text-right font-semibold">Undelivered NSI</th>
                  <th className="px-3 py-2 text-right font-semibold">Ach.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {performance.brandWiseTargets.map((row) => {
                  const brandAch =
                    row.targetBdt > 0
                      ? (row.salesNsi + row.undeliveredNsi) / row.targetBdt
                      : null;
                  return (
                    <tr key={row.brandName}>
                      <td className="px-3 py-2 text-white">{row.brandName}</td>
                      <td className="px-3 py-2 text-right">{formatBdtCompact(row.targetBdt)}</td>
                      <td className="px-3 py-2 text-right">{formatBdtCompact(row.salesNsi)}</td>
                      <td className="px-3 py-2 text-right">{formatBdtCompact(row.undeliveredNsi)}</td>
                      <td className="px-3 py-2 text-right">{formatPct(brandAch)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {diagnosticCount > 0 && (
            <div className="border-t border-white/10 px-3 py-2 text-[11px] text-amber-200">
              Diagnostics: {performance.diagnostics.unmatchedParties.length} unmatched parties ·{' '}
              {performance.diagnostics.noMtdActivityParties.length} without MTD activity ·{' '}
              {performance.diagnostics.missingBrandRows.length} missing brand rows ·{' '}
              {performance.diagnostics.missingBrandTargets.length} missing brand targets
              {performance.diagnostics.missingBrandSheet ? ' · Brand Wise_Tushar sheet missing' : ''}
              {performance.diagnostics.unmatchedParties.length > 0 && (
                <div className="mt-1 text-slate-300">
                  Unmatched: {performance.diagnostics.unmatchedParties.join(', ')}
                </div>
              )}
              {performance.diagnostics.missingBrandRows.length > 0 && (
                <div className="mt-1 text-slate-300">
                  Missing rows: {performance.diagnostics.missingBrandRows.join(', ')}
                </div>
              )}
              {performance.diagnostics.noMtdActivityParties.length > 0 && (
                <div className="mt-1 text-slate-300">
                  No MTD activity yet: {performance.diagnostics.noMtdActivityParties.join(', ')}
                </div>
              )}
              {performance.diagnostics.missingBrandTargets.length > 0 && (
                <div className="mt-1 text-slate-300">
                  Missing targets: {performance.diagnostics.missingBrandTargets.join(', ')}
                </div>
              )}
            </div>
          )}
        </details>
      </div>
    </section>
  );
};
