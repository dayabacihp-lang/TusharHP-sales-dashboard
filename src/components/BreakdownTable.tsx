import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Download } from 'lucide-react';
import type { DimensionBreakdownRow } from '../types/data';
import {
  exportRowsToCsv,
  formatBdtCompact,
  formatNumberCompact,
  formatPct,
  formatSignedPct,
  formatSignedPp,
} from '../lib/formatters';

interface BreakdownTableProps {
  title: string;
  subtitle?: string;
  rows: DimensionBreakdownRow[];
  dimensionLabel: string;
  onSelectRow?: (key: string) => void;
  exportName: string;
  maxHeightClass?: string;
}

type SortKey =
  | 'label'
  | 'targetNsi'
  | 'salesQty'
  | 'salesNsi'
  | 'salesTp'
  | 'undeliveredQty'
  | 'undeliveredNsi'
  | 'totalExpectedNsi'
  | 'actualAchPct'
  | 'combinedAchPct'
  | 'paceVarianceCombinedPct'
  | 'projectedEomCombinedNsi'
  | 'rdrBeforeUndelivered'
  | 'rdrAfterUndelivered'
  | 'momVsPriorMtdPct';

const STATUS_BADGE = {
  on_pace: { label: 'On Pace', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  watch: { label: 'Watch', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  behind: { label: 'Behind', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  no_target: { label: 'No Target', cls: 'bg-slate-100 text-slate-500 border-slate-200' },
};

const MOBILE_SORT_OPTIONS: Array<{ key: SortKey; label: string }> = [
  { key: 'totalExpectedNsi', label: 'Total Expected NSI' },
  { key: 'salesNsi', label: 'Sales NSI' },
  { key: 'targetNsi', label: 'Target NSI' },
  { key: 'combinedAchPct', label: 'Combined Ach %' },
  { key: 'paceVarianceCombinedPct', label: 'Pace Variance' },
  { key: 'projectedEomCombinedNsi', label: 'Projected EOM' },
  { key: 'rdrAfterUndelivered', label: 'RDR After Undel.' },
  { key: 'momVsPriorMtdPct', label: 'vs Prior MTD' },
  { key: 'label', label: 'Name (A–Z)' },
];

const STAT_TONE: Record<'default' | 'amber' | 'indigo' | 'emerald' | 'rose' | 'muted', string> = {
  default: 'text-slate-700',
  amber: 'text-amber-700',
  indigo: 'text-indigo-700',
  emerald: 'text-emerald-600',
  rose: 'text-rose-600',
  muted: 'text-slate-400',
};

const MobileStat: React.FC<{
  label: string;
  value: string;
  strong?: boolean;
  tone?: keyof typeof STAT_TONE;
}> = ({ label, value, strong, tone = 'default' }) => (
  <div className="min-w-0">
    <dt className="truncate text-[9px] font-semibold uppercase tracking-wider text-slate-400">{label}</dt>
    <dd className={`truncate ${strong ? 'font-bold text-slate-900' : 'font-medium'} ${strong ? '' : STAT_TONE[tone]}`}>
      {value}
    </dd>
  </div>
);

export const BreakdownTable: React.FC<BreakdownTableProps> = ({
  title,
  subtitle,
  rows,
  dimensionLabel,
  onSelectRow,
  exportName,
  maxHeightClass = 'max-h-[540px]',
}) => {
  const [sortKey, setSortKey] = useState<SortKey>('totalExpectedNsi');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else {
      setSortKey(key);
      setSortDir(key === 'label' ? 'asc' : 'desc');
    }
  };

  const sortedRows = useMemo(() => {
    return [...rows].sort((a, b) => {
      if (sortKey === 'label') {
        return sortDir === 'asc'
          ? a.label.localeCompare(b.label)
          : b.label.localeCompare(a.label);
      }
      const av = (a[sortKey] as number | null) ?? -Infinity;
      const bv = (b[sortKey] as number | null) ?? -Infinity;
      return sortDir === 'asc' ? av - bv : bv - av;
    });
  }, [rows, sortKey, sortDir]);

  const handleExport = () => {
    const headers = [
      dimensionLabel,
      'Target NSI',
      'Sales QTY',
      'Sales NSI',
      'Sales TP',
      'Undelivered QTY',
      'Undelivered NSI',
      'Total Expected NSI',
      'Actual Ach %',
      'Undelivered %',
      'Combined Ach %',
      'Pace Variance (pp)',
      'Projected EOM NSI',
      'RDR Before Undel.',
      'RDR After Undel.',
      'vs Prior MTD %',
      'Status',
    ];
    const csvRows = sortedRows.map((r) => [
      r.label,
      Math.round(r.targetNsi),
      Math.round(r.salesQty),
      Math.round(r.salesNsi),
      Math.round(r.salesTp),
      Math.round(r.undeliveredQty),
      Math.round(r.undeliveredNsi),
      Math.round(r.totalExpectedNsi),
      r.actualAchPct !== null ? (r.actualAchPct * 100).toFixed(1) : '',
      r.undeliveredPct !== null ? (r.undeliveredPct * 100).toFixed(1) : '',
      r.combinedAchPct !== null ? (r.combinedAchPct * 100).toFixed(1) : '',
      r.paceVarianceCombinedPct !== null ? (r.paceVarianceCombinedPct * 100).toFixed(1) : '',
      Math.round(r.projectedEomCombinedNsi),
      r.rdrBeforeUndelivered !== null ? Math.round(r.rdrBeforeUndelivered) : '',
      r.rdrAfterUndelivered !== null ? Math.round(r.rdrAfterUndelivered) : '',
      r.momVsPriorMtdPct !== null ? (r.momVsPriorMtdPct * 100).toFixed(1) : '',
      STATUS_BADGE[r.status].label,
    ]);
    exportRowsToCsv(exportName, headers, csvRows);
  };

  const SortIcon = ({ k }: { k: SortKey }) => {
    if (sortKey !== k) return <ArrowUpDown className="h-3 w-3 opacity-35" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-blue-600" />
    ) : (
      <ArrowDown className="h-3 w-3 text-blue-600" />
    );
  };

  const thBtn = (k: SortKey, text: string, align: 'left' | 'right' = 'right') => (
    <button
      onClick={() => toggleSort(k)}
      className={`inline-flex items-center gap-1 font-semibold uppercase tracking-wider text-[10px] hover:text-slate-900 transition-colors ${
        align === 'right' ? 'justify-end w-full' : ''
      }`}
    >
      <span>{text}</span>
      <SortIcon k={k} />
    </button>
  );

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-medium text-slate-400 tabular-nums">
            {rows.length} rows
          </span>
          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Mobile card list (< md) */}
      <div className="md:hidden">
        <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2">
          <label htmlFor={`sort-${exportName}`} className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Sort
          </label>
          <select
            id={`sort-${exportName}`}
            value={sortKey}
            onChange={(e) => {
              const k = e.target.value as SortKey;
              setSortKey(k);
              setSortDir(k === 'label' ? 'asc' : 'desc');
            }}
            className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-800"
          >
            {MOBILE_SORT_OPTIONS.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600"
            aria-label={sortDir === 'desc' ? 'Sorted high to low' : 'Sorted low to high'}
          >
            {sortDir === 'desc' ? <ArrowDown className="h-4 w-4" /> : <ArrowUp className="h-4 w-4" />}
          </button>
        </div>

        <div className="max-h-[70vh] divide-y divide-slate-100 overflow-auto bi-scroll tabular-nums">
          {sortedRows.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-slate-400">No records match the current filters.</p>
          ) : (
            sortedRows.map((r) => {
              const badge = STATUS_BADGE[r.status];
              const actualW = Math.min(100, Math.max(0, (r.actualAchPct ?? 0) * 100));
              const undelW = Math.min(100 - actualW, Math.max(0, (r.undeliveredPct ?? 0) * 100));
              const varCls =
                r.paceVarianceCombinedPct === null
                  ? 'text-slate-400'
                  : r.paceVarianceCombinedPct >= 0
                    ? 'text-emerald-600'
                    : r.paceVarianceCombinedPct >= -0.1
                      ? 'text-amber-600'
                      : 'text-rose-600';
              return (
                <div
                  key={r.key}
                  role={onSelectRow ? 'button' : undefined}
                  tabIndex={onSelectRow ? 0 : undefined}
                  onClick={() => onSelectRow?.(r.key)}
                  onKeyDown={(e) => {
                    if (onSelectRow && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      onSelectRow(r.key);
                    }
                  }}
                  className={`px-3 py-3 ${onSelectRow ? 'cursor-pointer active:bg-blue-50/50' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-semibold leading-tight text-slate-900">{r.label}</div>
                      {r.sublabel && (
                        <div className="mt-0.5 truncate text-[10px] leading-tight text-slate-400">
                          {r.sublabel} {r.brand ? `· ${r.brand}` : ''}
                        </div>
                      )}
                    </div>
                    <span
                      className={`shrink-0 inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                  </div>

                  {r.targetNsi > 0 && (
                    <div className="mt-2">
                      <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full bg-blue-500" style={{ width: `${actualW}%` }} />
                        <div className="h-full bg-amber-400" style={{ width: `${undelW}%` }} />
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500">
                        <span>
                          Act {formatPct(r.actualAchPct)} · Comb{' '}
                          <strong className="text-blue-700">{formatPct(r.combinedAchPct)}</strong>
                        </span>
                        <span className={`font-semibold ${varCls}`}>{formatSignedPp(r.paceVarianceCombinedPct)}</span>
                      </div>
                    </div>
                  )}

                  <dl className="mt-2.5 grid grid-cols-3 gap-x-2 gap-y-2 text-[11px]">
                    <MobileStat label="Sales NSI" value={formatBdtCompact(r.salesNsi)} strong />
                    <MobileStat
                      label="Undel. NSI"
                      value={r.undeliveredNsi > 0 ? formatBdtCompact(r.undeliveredNsi) : '—'}
                      tone="amber"
                    />
                    <MobileStat label="Total Exp." value={formatBdtCompact(r.totalExpectedNsi)} strong />
                    <MobileStat label="Target" value={r.targetNsi > 0 ? formatBdtCompact(r.targetNsi) : '—'} />
                    <MobileStat label="Proj. EOM" value={formatBdtCompact(r.projectedEomCombinedNsi)} />
                    <MobileStat
                      label="RDR After"
                      value={r.rdrAfterUndelivered !== null ? `${formatBdtCompact(r.rdrAfterUndelivered)}/d` : '—'}
                      tone="indigo"
                    />
                    <MobileStat label="Sales QTY" value={formatNumberCompact(r.salesQty)} />
                    <MobileStat
                      label="vs Prior MTD"
                      value={formatSignedPct(r.momVsPriorMtdPct)}
                      tone={
                        r.momVsPriorMtdPct === null ? 'muted' : r.momVsPriorMtdPct >= 0 ? 'emerald' : 'rose'
                      }
                    />
                  </dl>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className={`hidden md:block overflow-auto bi-scroll ${maxHeightClass}`}>
        <table className="min-w-full border-collapse text-xs">
          <thead className="sticky top-0 z-10 bg-slate-50 text-slate-500 border-b border-slate-200">
            <tr>
              <th className="sticky left-0 z-20 bg-slate-50 px-3 py-2.5 text-left min-w-[128px] sm:min-w-[200px]">
                {thBtn('label', dimensionLabel, 'left')}
              </th>
              <th className="px-2.5 py-2.5 text-right whitespace-nowrap">{thBtn('targetNsi', 'Target NSI')}</th>
              <th className="px-2.5 py-2.5 text-right whitespace-nowrap">{thBtn('salesQty', 'Sales QTY')}</th>
              <th className="px-2.5 py-2.5 text-right whitespace-nowrap">{thBtn('salesNsi', 'Sales NSI')}</th>
              <th className="px-2.5 py-2.5 text-right whitespace-nowrap">{thBtn('salesTp', 'Sales TP')}</th>
              <th className="px-2.5 py-2.5 text-right whitespace-nowrap">{thBtn('undeliveredQty', 'Undel. QTY')}</th>
              <th className="px-2.5 py-2.5 text-right whitespace-nowrap">{thBtn('undeliveredNsi', 'Undel. NSI')}</th>
              <th className="px-2.5 py-2.5 text-right whitespace-nowrap">{thBtn('totalExpectedNsi', 'Total Exp.')}</th>
              <th className="px-2.5 py-2.5 text-right whitespace-nowrap">{thBtn('actualAchPct', 'Act. %')}</th>
              <th className="px-2.5 py-2.5 text-right whitespace-nowrap">{thBtn('combinedAchPct', 'Comb. %')}</th>
              <th className="px-2.5 py-2.5 text-right whitespace-nowrap">{thBtn('paceVarianceCombinedPct', 'Pace Var.')}</th>
              <th className="px-2.5 py-2.5 text-right whitespace-nowrap">{thBtn('projectedEomCombinedNsi', 'Proj. EOM')}</th>
              <th className="px-2.5 py-2.5 text-right whitespace-nowrap">{thBtn('rdrBeforeUndelivered', 'RDR Before')}</th>
              <th className="px-2.5 py-2.5 text-right whitespace-nowrap">{thBtn('rdrAfterUndelivered', 'RDR After')}</th>
              <th className="px-2.5 py-2.5 text-right whitespace-nowrap">{thBtn('momVsPriorMtdPct', 'vs Prior MTD')}</th>
              <th className="px-3 py-2.5 text-center whitespace-nowrap font-semibold uppercase tracking-wider text-[10px]">
                Status
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 tabular-nums">
            {sortedRows.length === 0 ? (
              <tr>
                <td colSpan={16} className="px-4 py-8 text-center text-slate-400">
                  No records match the current filters.
                </td>
              </tr>
            ) : (
              sortedRows.map((r) => {
                const badge = STATUS_BADGE[r.status];
                return (
                  <tr
                    key={r.key}
                    onClick={() => onSelectRow?.(r.key)}
                    className={`group transition-colors hover:bg-blue-50/40 ${
                      onSelectRow ? 'cursor-pointer' : ''
                    }`}
                  >
                    <td className="sticky left-0 z-10 max-w-[140px] sm:max-w-none bg-white group-hover:bg-blue-50/40 px-3 py-2.5 text-left border-r border-slate-100">
                      <div className="font-semibold text-slate-900 leading-tight">{r.label}</div>
                      {r.sublabel && (
                        <div className="text-[10px] text-slate-400 leading-tight mt-0.5">
                          {r.sublabel} {r.brand ? `· ${r.brand}` : ''}
                        </div>
                      )}
                    </td>
                    <td className="px-2.5 py-2.5 text-right text-slate-600 whitespace-nowrap">
                      {r.targetNsi > 0 ? formatBdtCompact(r.targetNsi) : '—'}
                    </td>
                    <td className="px-2.5 py-2.5 text-right text-slate-600 whitespace-nowrap">
                      {formatNumberCompact(r.salesQty)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-medium text-slate-900 whitespace-nowrap">
                      {formatBdtCompact(r.salesNsi)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right text-slate-500 whitespace-nowrap">
                      {formatBdtCompact(r.salesTp)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right text-amber-700 whitespace-nowrap">
                      {r.undeliveredQty > 0 ? formatNumberCompact(r.undeliveredQty) : '—'}
                    </td>
                    <td className="px-2.5 py-2.5 text-right text-amber-700 font-medium whitespace-nowrap">
                      {r.undeliveredNsi > 0 ? formatBdtCompact(r.undeliveredNsi) : '—'}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-bold text-slate-900 whitespace-nowrap">
                      {formatBdtCompact(r.totalExpectedNsi)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right text-slate-700 whitespace-nowrap">
                      {formatPct(r.actualAchPct)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-semibold text-blue-700 whitespace-nowrap">
                      {formatPct(r.combinedAchPct)}
                    </td>
                    <td
                      className={`px-2.5 py-2.5 text-right font-semibold whitespace-nowrap ${
                        r.paceVarianceCombinedPct === null
                          ? 'text-slate-400'
                          : r.paceVarianceCombinedPct >= 0
                            ? 'text-emerald-600'
                            : r.paceVarianceCombinedPct >= -0.1
                              ? 'text-amber-600'
                              : 'text-rose-600'
                      }`}
                    >
                      {formatSignedPp(r.paceVarianceCombinedPct)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right text-slate-700 whitespace-nowrap">
                      {formatBdtCompact(r.projectedEomCombinedNsi)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right text-slate-600 whitespace-nowrap">
                      {r.rdrBeforeUndelivered !== null ? formatBdtCompact(r.rdrBeforeUndelivered) : '—'}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-semibold text-indigo-700 whitespace-nowrap">
                      {r.rdrAfterUndelivered !== null ? formatBdtCompact(r.rdrAfterUndelivered) : '—'}
                    </td>
                    <td
                      className={`px-2.5 py-2.5 text-right font-medium whitespace-nowrap ${
                        r.momVsPriorMtdPct === null
                          ? 'text-slate-400'
                          : r.momVsPriorMtdPct >= 0
                            ? 'text-emerald-600'
                            : 'text-rose-600'
                      }`}
                    >
                      {formatSignedPct(r.momVsPriorMtdPct)}
                    </td>
                    <td className="px-3 py-2.5 text-center whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
