import React, { useState } from 'react';
import * as XLSX from 'xlsx';
import {
  CheckCircle2,
  Download,
  Info,
  Plus,
  Trash2,
  FileSpreadsheet,
} from 'lucide-react';
import type {
  ColumnMapDiagnostic,
  TargetRow,
  TargetsSnapshot,
} from '../types/data';
import { formatBdtFull, formatNumberFull } from '../lib/formatters';

interface TargetsMappingTabProps {
  targetsSnapshot: TargetsSnapshot;
  diagnostics: ColumnMapDiagnostic[];
  defaultMonth: string;
  partyOptions: string[];
  brandOptions: string[];
  onUpdateTargets: (snapshot: TargetsSnapshot) => void;
}

export const TargetsMappingTab: React.FC<TargetsMappingTabProps> = ({
  targetsSnapshot,
  diagnostics,
  defaultMonth,
  partyOptions,
  brandOptions,
  onUpdateTargets,
}) => {
  const [form, setForm] = useState<TargetRow>({
    month: defaultMonth,
    partyName: 'ALL',
    brand: 'ALL',
    sku: 'ALL',
    targetQty: 0,
    targetNsi: 0,
    targetTp: 0,
  });

  const handleAddTarget = (e: React.FormEvent) => {
    e.preventDefault();
    if (form.targetQty <= 0 && form.targetNsi <= 0 && form.targetTp <= 0) return;
    onUpdateTargets({
      ...targetsSnapshot,
      isScaffoldedBaseline: false,
      note: 'Modified live in browser. Click "Export Target_Setup.xlsx" to save back to disk.',
      targets: [form, ...targetsSnapshot.targets],
    });
    setForm((prev) => ({ ...prev, targetQty: 0, targetNsi: 0, targetTp: 0 }));
  };

  const handleDeleteTarget = (idx: number) => {
    onUpdateTargets({
      ...targetsSnapshot,
      isScaffoldedBaseline: false,
      targets: targetsSnapshot.targets.filter((_, i) => i !== idx),
    });
  };

  const handleExportWorkbook = () => {
    const rows = targetsSnapshot.targets.map((t) => ({
      Month: t.month,
      'Party Name': t.partyName,
      Brand: t.brand,
      SKU: t.sku,
      Target_QTY: t.targetQty,
      Target_NSI: t.targetNsi,
      Target_TP: t.targetTp,
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows, {
      header: ['Month', 'Party Name', 'Brand', 'SKU', 'Target_QTY', 'Target_NSI', 'Target_TP'],
    });
    ws['!cols'] = [
      { wch: 12 },
      { wch: 24 },
      { wch: 26 },
      { wch: 14 },
      { wch: 14 },
      { wch: 16 },
      { wch: 16 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'Targets');
    XLSX.writeFile(wb, 'Target_Setup.xlsx');
  };

  return (
    <div className="space-y-6">
      {/* Baseline notice */}
      <div
        className={`flex flex-wrap items-start justify-between gap-3 rounded-xl border p-4 ${
          targetsSnapshot.isScaffoldedBaseline
            ? 'border-amber-200 bg-amber-50/70 text-amber-900'
            : 'border-blue-200 bg-blue-50/60 text-blue-900'
        }`}
      >
        <div className="flex items-start gap-2.5">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="text-xs leading-relaxed">
            <p className="font-semibold">
              {targetsSnapshot.sourceFile} · Sheet: &ldquo;{targetsSnapshot.sheetName}&rdquo; (
              {targetsSnapshot.targets.length} rows)
            </p>
            <p className="mt-0.5 opacity-85">{targetsSnapshot.note}</p>
          </div>
        </div>
        <button
          onClick={handleExportWorkbook}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
        >
          <Download className="h-3.5 w-3.5" />
          Export Target_Setup.xlsx
        </button>
      </div>

      {/* Add Target Rule Form */}
      <form
        onSubmit={handleAddTarget}
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-card"
      >
        <h3 className="text-sm font-bold text-slate-900 mb-3">
          Add Target Rule (supports &ldquo;ALL&rdquo; wildcards)
        </h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8 items-end">
          <div>
            <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Month</label>
            <input
              type="text"
              value={form.month}
              onChange={(e) => setForm({ ...form, month: e.target.value })}
              placeholder="2026-12"
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Party Name</label>
            <input
              list="party-list"
              value={form.partyName}
              onChange={(e) => setForm({ ...form, partyName: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
            />
            <datalist id="party-list">
              <option value="ALL" />
              {partyOptions.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Brand</label>
            <input
              list="brand-list"
              value={form.brand}
              onChange={(e) => setForm({ ...form, brand: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
            />
            <datalist id="brand-list">
              <option value="ALL" />
              {brandOptions.map((b) => (
                <option key={b} value={b} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">SKU</label>
            <input
              type="text"
              value={form.sku}
              onChange={(e) => setForm({ ...form, sku: e.target.value })}
              placeholder="ALL or Code"
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Target_QTY</label>
            <input
              type="number"
              min="0"
              value={form.targetQty}
              onChange={(e) => setForm({ ...form, targetQty: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs tabular-nums focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Target_NSI</label>
            <input
              type="number"
              min="0"
              value={form.targetNsi}
              onChange={(e) => setForm({ ...form, targetNsi: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs tabular-nums focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Target_TP</label>
            <input
              type="number"
              min="0"
              value={form.targetTp}
              onChange={(e) => setForm({ ...form, targetTp: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs tabular-nums focus:border-blue-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" /> Add
          </button>
        </div>
      </form>

      {/* Targets Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-card overflow-hidden">
        <div className="border-b border-slate-100 px-4 py-3">
          <h3 className="text-sm font-bold text-slate-900">Active Target Rules</h3>
          <p className="text-xs text-slate-500">
            Wildcard precedence avoids double-counting: Global (ALL, ALL, ALL) for overview, exact Party/Brand/SKU rows for slices.
          </p>
        </div>
        <div className="overflow-auto bi-scroll max-h-[340px]">
          <table className="min-w-full border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase">Month</th>
                <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase">Party Name</th>
                <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase">Brand</th>
                <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase">SKU</th>
                <th className="px-3 py-2 text-right text-[10px] font-semibold uppercase">Target_QTY</th>
                <th className="px-3 py-2 text-right text-[10px] font-semibold uppercase">Target_NSI</th>
                <th className="px-3 py-2 text-right text-[10px] font-semibold uppercase">Target_TP</th>
                <th className="px-3 py-2 text-center text-[10px] font-semibold uppercase w-12"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {targetsSnapshot.targets.map((t, idx) => (
                <tr key={idx} className="hover:bg-slate-50">
                  <td className="px-3 py-2 font-medium text-slate-800">{t.month}</td>
                  <td className="px-3 py-2">
                    {t.partyName === 'ALL' ? (
                      <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">ALL</span>
                    ) : (
                      <span className="text-slate-900 font-medium">{t.partyName}</span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    {t.brand === 'ALL' ? (
                      <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">ALL</span>
                    ) : (
                      <span className="text-slate-900 font-medium">{t.brand}</span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    {t.sku === 'ALL' ? (
                      <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">ALL</span>
                    ) : (
                      <span className="text-slate-900 font-medium">{t.sku}</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right text-slate-700">{formatNumberFull(t.targetQty)}</td>
                  <td className="px-3 py-2 text-right font-semibold text-slate-900">{formatBdtFull(t.targetNsi)}</td>
                  <td className="px-3 py-2 text-right text-slate-600">{formatBdtFull(t.targetTp)}</td>
                  <td className="px-3 py-2 text-center">
                    <button
                      onClick={() => handleDeleteTarget(idx)}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      title="Delete target rule"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Column-Mapping Diagnostics */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-card overflow-hidden">
        <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3">
          <FileSpreadsheet className="h-4 w-4 text-blue-600" />
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Flexible Column-Mapping Diagnostics
            </h3>
            <p className="text-xs text-slate-500">
              Case- and space-insensitive header normalization across MTD and historical workbooks
            </p>
          </div>
        </div>
        <div className="divide-y divide-slate-100">
          {diagnostics.slice(0, 6).map((d, i) => (
            <div key={i} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span className="text-xs font-bold text-slate-900">{d.source}</span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                    Sheet: {d.sheetName}
                  </span>
                </div>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {Object.keys(d.mapped).length} mapped / {d.totalHeaders} headers · {d.rowCount.toLocaleString()} rows
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(d.mapped).map(([canon, raw]) => (
                  <span
                    key={canon}
                    className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50/70 px-2 py-0.5 text-[10px]"
                  >
                    <strong className="text-emerald-800">{canon}</strong>
                    <span className="text-emerald-600">←</span>
                    <span className="text-slate-700">{raw}</span>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
