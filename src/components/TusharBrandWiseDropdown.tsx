import React from 'react';
import { ChevronDown } from 'lucide-react';
import type { TusharBrandPerformanceRow } from '../types/data';
import { formatBdtFull, formatPct } from '../lib/formatters';

interface TusharBrandWiseDropdownProps {
  rows: TusharBrandPerformanceRow[];
}

export const TusharBrandWiseDropdown: React.FC<TusharBrandWiseDropdownProps> = ({ rows }) => (
  <details className="group overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-bold text-slate-900 marker:content-none">
      <span>Brand Wise</span>
      <span className="flex items-center gap-2 text-xs font-medium text-slate-500">
        {rows.length} rows
        <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
      </span>
    </summary>
    <div className="max-h-[520px] overflow-auto border-t border-slate-100 bi-scroll">
      <table className="min-w-[760px] w-full border-collapse text-xs tabular-nums">
        <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-slate-500">
          <tr>
            <th className="px-4 py-2.5 text-left font-semibold uppercase tracking-wider text-[10px]">
              Brand Name
            </th>
            <th className="px-3 py-2.5 text-right font-semibold uppercase tracking-wider text-[10px]">
              Target
            </th>
            <th className="px-3 py-2.5 text-right font-semibold uppercase tracking-wider text-[10px]">
              NSI
            </th>
            <th className="px-3 py-2.5 text-right font-semibold uppercase tracking-wider text-[10px]">
              Undelivered NSI
            </th>
            <th className="px-3 py-2.5 text-right font-semibold uppercase tracking-wider text-[10px]">
              NSI+Undelivered
            </th>
            <th className="px-4 py-2.5 text-right font-semibold uppercase tracking-wider text-[10px]">
              Ach%
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row) => {
            const isGrandTotal = row.rowType === 'grand_total';
            const isSubtotal = row.rowType === 'subtotal';
            return (
              <tr
                key={`${row.rowType}-${row.brandName}`}
                className={
                  isGrandTotal
                    ? 'border-t-2 border-blue-200 bg-blue-50 font-bold text-slate-900'
                    : isSubtotal
                      ? 'bg-slate-100 font-semibold text-slate-800'
                      : 'text-slate-700 hover:bg-slate-50'
                }
              >
                <td className="px-4 py-2.5">{row.brandName}</td>
                <td className="px-3 py-2.5 text-right">
                  {row.targetPresent ? formatBdtFull(row.targetBdt) : '—'}
                </td>
                <td className="px-3 py-2.5 text-right">{formatBdtFull(row.salesNsi)}</td>
                <td className="px-3 py-2.5 text-right">
                  {formatBdtFull(row.undeliveredNsi)}
                </td>
                <td className="px-3 py-2.5 text-right">{formatBdtFull(row.combinedNsi)}</td>
                <td className="px-4 py-2.5 text-right">
                  {row.achievementPct === null ? '—' : formatPct(row.achievementPct, 1)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  </details>
);
