import React from 'react';
import type { CollaborationMetrics, TimePaceContext } from '../types/data';
import { formatBdtCompact, formatPct, formatSignedPp } from '../lib/formatters';

interface PaceBarProps {
  metrics: CollaborationMetrics;
  pace: TimePaceContext;
}

export const PaceBar: React.FC<PaceBarProps> = ({ metrics, pace }) => {
  const hasTarget = metrics.targetNsi > 0;
  const actualPct = metrics.actualAchPct ?? 0;
  const undelPct = metrics.undeliveredPct ?? 0;
  const combinedPct = metrics.combinedAchPct ?? 0;
  const elapsedPct = pace.timeElapsedPct;

  const actualWidth = Math.min(100, Math.max(0, actualPct * 100));
  const undelWidth = Math.min(100 - actualWidth, Math.max(0, undelPct * 100));
  const markerPos = Math.min(100, Math.max(0, elapsedPct * 100));

  const statusMeta =
    metrics.status === 'on_pace'
      ? { label: 'On Pace', cls: 'bg-emerald-500/15 text-emerald-100 border-emerald-400/40' }
      : metrics.status === 'watch'
        ? { label: 'Watch Closely', cls: 'bg-amber-500/20 text-amber-100 border-amber-400/40' }
        : metrics.status === 'behind'
          ? { label: 'Behind Pace', cls: 'bg-rose-500/20 text-rose-100 border-rose-400/40' }
          : { label: 'No Target Set', cls: 'bg-slate-500/20 text-slate-200 border-slate-400/30' };

  return (
    <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-brand-900 to-slate-900 p-4 sm:p-5 text-white shadow-card-hover">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-blue-200">
              Monthly Target Time-Pace Collaboration
            </h2>
            <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.cls}`}>
              {statusMeta.label}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-300 tabular-nums">
            As of <strong className="text-white">{pace.asOfDate}</strong> ({pace.timeZone}) · Day{' '}
            <strong className="text-white">{pace.daysElapsed}</strong> of{' '}
            <strong className="text-white">{pace.totalDaysInMonth}</strong> ·{' '}
            <strong className="text-white">{pace.daysRemaining}</strong> day
            {pace.daysRemaining === 1 ? '' : 's'} remaining
          </p>
        </div>

        <div className="flex w-full items-center justify-between gap-3 tabular-nums sm:w-auto sm:justify-start sm:gap-5">
          <div className="text-right">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Time Elapsed</div>
            <div className="text-lg font-bold text-white sm:text-xl">{formatPct(elapsedPct)}</div>
          </div>
          <div className="h-8 w-px bg-white/15" />
          <div className="text-right">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Combined Ach</div>
            <div className="text-lg font-bold text-sky-300 sm:text-xl">
              {hasTarget ? formatPct(combinedPct) : '—'}
            </div>
          </div>
          <div className="h-8 w-px bg-white/15" />
          <div className="text-right">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Pace Variance</div>
            <div
              className={`text-lg font-bold sm:text-xl ${
                metrics.paceVarianceCombinedPct === null
                  ? 'text-slate-300'
                  : metrics.paceVarianceCombinedPct >= 0
                    ? 'text-emerald-300'
                    : metrics.paceVarianceCombinedPct >= -0.1
                      ? 'text-amber-300'
                      : 'text-rose-300'
              }`}
            >
              {formatSignedPp(metrics.paceVarianceCombinedPct)}
            </div>
          </div>
        </div>
      </div>

      {/* Stacked Progress Bar with Vertical Time-Elapsed Marker */}
      <div className="mt-7 sm:mt-5">
        <div className="relative h-7 w-full rounded-lg bg-white/10 p-1">
          <div className="relative flex h-full w-full overflow-hidden rounded-md">
            <div
              className="h-full bg-gradient-to-r from-blue-500 to-sky-400 transition-all duration-500 flex items-center justify-end pr-1.5"
              style={{ width: `${actualWidth}%` }}
              title={`Sales Till Date: ${formatBdtCompact(metrics.salesNsi)} (${formatPct(actualPct)})`}
            >
              {actualWidth >= 14 && (
                <span className="text-[10px] font-bold text-white drop-shadow tabular-nums">
                  {formatPct(actualPct)}
                </span>
              )}
            </div>
            <div
              className="h-full bg-gradient-to-r from-amber-400 to-amber-300 transition-all duration-500 flex items-center justify-center"
              style={{ width: `${undelWidth}%` }}
              title={`Undelivered Till Date: ${formatBdtCompact(metrics.undeliveredNsi)} (${formatPct(undelPct)})`}
            >
              {undelWidth >= 12 && (
                <span className="text-[10px] font-bold text-slate-900 tabular-nums">
                  +{formatPct(undelPct)}
                </span>
              )}
            </div>
          </div>

          {/* Time-Elapsed Vertical Benchmark Marker */}
          <div
            className="pointer-events-none absolute -top-1.5 -bottom-1.5 z-10 w-0.5 bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)] transition-all duration-500"
            style={{ left: `${markerPos}%` }}
          >
            <div className="absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-slate-900 shadow tabular-nums">
              Pace {formatPct(elapsedPct)}
            </div>
          </div>
        </div>

        {/* Legend Row */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300 tabular-nums">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 sm:gap-5">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-sky-400" />
              Sales Till Date: <strong className="text-white">{formatBdtCompact(metrics.salesNsi)}</strong>{' '}
              ({hasTarget ? formatPct(actualPct) : '—'})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" />
              Undelivered Till Date: <strong className="text-white">{formatBdtCompact(metrics.undeliveredNsi)}</strong>{' '}
              ({hasTarget ? formatPct(undelPct) : '—'})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-0.5 bg-white" />
              Linear Time-Elapsed Target:{' '}
              <strong className="text-white">
                {hasTarget ? formatBdtCompact(metrics.targetNsi * elapsedPct) : '—'}
              </strong>
            </span>
          </div>
          <div>
            Target: <strong className="text-white">{hasTarget ? formatBdtCompact(metrics.targetNsi) : 'Not Set'}</strong>
          </div>
        </div>
      </div>
    </div>
  );
};
