import React, { useState } from 'react';
import * as XLSX from 'xlsx';
import {
  CheckCircle2,
  Download,
  Info,
  Plus,
  Search,
  Trash2,
  FileSpreadsheet,
  AlertTriangle,
} from 'lucide-react';
import type {
  AccountWiseTargetViewRow,
  BrandWiseTargetViewRow,
  ColumnMapDiagnostic,
  TargetRow,
  TargetsSnapshot,
} from '../types/data';
import { formatBdtCompact, formatBdtFull, formatNumberFull, formatPct } from '../lib/formatters';

interface TargetsMappingTabProps {
  targetsSnapshot: TargetsSnapshot;
  diagnostics: ColumnMapDiagnostic[];
  defaultMonth: string;
  asOfDate: string;
  timeElapsedPct: number;
  partyOptions: string[];
  brandOptions: string[];
  onUpdateTargets: (snapshot: TargetsSnapshot) => void;
}

export const TargetsMappingTab: React.FC<TargetsMappingTabProps> = ({
  targetsSnapshot,
  diagnostics,
  defaultMonth,
  asOfDate,
  timeElapsedPct,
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
  const [accountSearch, setAccountSearch] = useState('');
  const [brandSearch, setBrandSearch] = useState('');
  const [collectionSearch, setCollectionSearch] = useState('');
  const [collectionAccount, setCollectionAccount] = useState('ALL');
  const [diagnosticSearch, setDiagnosticSearch] = useState('');

  const filterRows = <T extends { partyName: string }>(rows: T[], query: string): T[] => {
    const q = query.trim().toLowerCase();
    return q ? rows.filter((row) => row.partyName.toLowerCase().includes(q)) : rows;
  };
  const filteredAccounts = filterRows(targetsSnapshot.accountWiseTargets ?? [], accountSearch);
  const filteredBrands = (targetsSnapshot.brandWiseTargets ?? []).filter((row) =>
    row.brandName.toLowerCase().includes(brandSearch.trim().toLowerCase())
  );
  const filteredCollections = (targetsSnapshot.accountWiseCollection ?? []).filter((row) => {
    if (collectionAccount !== 'ALL' && row.partyName !== collectionAccount) return false;
    return row.partyName.toLowerCase().includes(collectionSearch.trim().toLowerCase());
  });
  const filteredDiagnostics = (targetsSnapshot.matchingDiagnostics ?? []).filter((row) =>
    row.name.toLowerCase().includes(diagnosticSearch.trim().toLowerCase())
  );
  const unmatchedCount = (targetsSnapshot.matchingDiagnostics ?? []).filter((row) => !row.matched).length;
  const varianceCount = (targetsSnapshot.matchingDiagnostics ?? []).filter((row) => row.varianceBdt !== 0).length;
  const flaggedCount = (targetsSnapshot.matchingDiagnostics ?? []).filter((row) => row.flags.length > 0).length;

  const renderProgress = (salesBdt: number, undeliveredBdt: number, targetBdt: number) => {
    const safeTarget = Math.max(0, targetBdt);
    const actualWidth = safeTarget > 0 ? Math.min(100, Math.max(0, (salesBdt / safeTarget) * 100)) : 0;
    const undeliveredWidth =
      safeTarget > 0
        ? Math.min(100 - actualWidth, Math.max(0, (undeliveredBdt / safeTarget) * 100))
        : 0;
    return (
      <div className="relative h-5 min-w-28 rounded-md bg-slate-100 p-0.5" title={`Time elapsed: ${formatPct(timeElapsedPct)}`}>
        <div className="flex h-full overflow-hidden rounded">
          <div className="bg-gradient-to-r from-blue-600 to-sky-400" style={{ width: `${actualWidth}%` }} />
          <div className="bg-gradient-to-r from-amber-400 to-amber-300" style={{ width: `${undeliveredWidth}%` }} />
        </div>
        <div
          className="pointer-events-none absolute -top-1 -bottom-1 z-10 w-0.5 bg-slate-900 shadow"
          style={{ left: `${Math.min(100, Math.max(0, timeElapsedPct * 100))}%` }}
        />
      </div>
    );
  };

  const exactBdt = (value: number) =>
    value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const collectionAccounts = [...new Set(
    (targetsSnapshot.accountWiseCollection ?? []).map((row) => row.partyName)
  )].sort();
  const searchField = (
    value: string,
    onChange: (value: string) => void,
    placeholder: string
  ) => (
    <div className="relative w-full sm:w-56">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs focus:border-blue-500 focus:outline-none"
      />
    </div>
  );

  const renderTargetTable = (
    title: string,
    subtitle: string,
    rows: Array<AccountWiseTargetViewRow | BrandWiseTargetViewRow>,
    search: string,
    setSearch: (value: string) => void,
    placeholder: string
  ) => (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>
        {searchField(search, setSearch, placeholder)}
      </div>
      <div className="overflow-auto bi-scroll max-h-[360px]">
        <table className="min-w-full border-collapse text-xs">
          <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-slate-500">
            <tr>
              <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase">Account / Brand</th>
              <th className="px-3 py-2 text-right text-[10px] font-semibold uppercase">Target</th>
              <th className="px-3 py-2 text-right text-[10px] font-semibold uppercase">Achievement · Sales</th>
              <th className="px-3 py-2 text-right text-[10px] font-semibold uppercase">Undelivered</th>
              <th className="px-3 py-2 text-right text-[10px] font-semibold uppercase">Sales + Undel.</th>
              <th className="px-3 py-2 text-right text-[10px] font-semibold uppercase">Ach %</th>
              <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase">Time-Pass</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 tabular-nums">
            {rows.map((row) => {
              const label = 'partyName' in row ? row.partyName : row.brandName;
              const combined = row.salesBdt + row.undeliveredBdt;
              return (
                <tr key={label} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-3 py-2 font-semibold text-slate-900">
                    {label}
                    {!row.matched && <span className="ml-2 rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-bold text-rose-700">UNMATCHED</span>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right font-medium text-slate-800">{formatBdtCompact(row.targetBdt)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right text-blue-700">{formatBdtCompact(row.salesBdt)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right text-amber-700">{formatBdtCompact(row.undeliveredBdt)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right font-semibold text-slate-900">{formatBdtCompact(combined)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right text-slate-700">{row.targetBdt > 0 ? formatPct(combined / row.targetBdt) : '—'}</td>
                  <td className="min-w-32 px-3 py-2">{renderProgress(row.salesBdt, row.undeliveredBdt, row.targetBdt)}</td>
                </tr>
              );
            })}
            {!rows.length && <tr><td colSpan={7} className="px-3 py-6 text-center text-slate-400">No matching rows.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-4 border-t border-slate-100 px-4 py-2 text-[10px] text-slate-500">
        <span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-sky-400" />Sales Till Date</span>
        <span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-amber-400" />Undelivered Till Date</span>
        <span><i className="mr-1 inline-block h-2 w-0.5 bg-slate-900 align-middle" />Dhaka time elapsed</span>
      </div>
    </section>
  );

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
      <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-brand-900 to-slate-900 p-4 text-white shadow-card sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-blue-200">Targets &amp; Mapping · Time-Pass</h2>
            <p className="mt-1 text-xs text-slate-300">
              Fixed targets from Target_Setup.xlsx · Sales and undelivered from Till Date.xlsx · As of {asOfDate} (Asia/Dhaka)
            </p>
          </div>
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Time Elapsed</div>
            <div className="text-lg font-bold tabular-nums">{formatPct(timeElapsedPct)}</div>
          </div>
        </div>
      </div>

      {renderTargetTable(
        'Account Wise Tgt Vs Ach',
        'Fixed account target · dynamic Till Date sales and undelivered (BDT)',
        filteredAccounts,
        accountSearch,
        setAccountSearch,
        'Search account…'
      )}

      {renderTargetTable(
        'Brand Wise Target vs Achievement',
        'Fixed brand target · dynamic Till Date sales and undelivered (BDT)',
        filteredBrands,
        brandSearch,
        setBrandSearch,
        'Search brand…'
      )}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Account Wise Collection · History</h3>
            <p className="text-xs text-slate-500">Collection values as recorded on the Account Wise Collection sheet; no target comparison.</p>
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <select
              value={collectionAccount}
              onChange={(event) => setCollectionAccount(event.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
            >
              <option value="ALL">All accounts</option>
              {collectionAccounts.map((account) => <option key={account} value={account}>{account}</option>)}
            </select>
            {searchField(collectionSearch, setCollectionSearch, 'Search account…')}
          </div>
        </div>
        <div className="overflow-auto bi-scroll max-h-[300px]">
          <table className="min-w-full border-collapse text-xs">
            <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-slate-500">
              <tr>
                <th className="px-4 py-2 text-left text-[10px] font-semibold uppercase">Account</th>
                <th className="px-4 py-2 text-right text-[10px] font-semibold uppercase">Collection Till Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {filteredCollections.map((row, index) => (
                <tr key={`${row.partyName}-${index}`} className="hover:bg-slate-50">
                  <td className="px-4 py-2 font-medium text-slate-800">{row.partyName}</td>
                  <td className="px-4 py-2 text-right text-slate-700">{row.collectionBdt === null ? '—' : formatBdtFull(row.collectionBdt)}</td>
                </tr>
              ))}
              {!filteredCollections.length && <tr><td colSpan={2} className="px-4 py-6 text-center text-slate-400">No matching collection rows.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-amber-200 bg-white shadow-card">
        <div className="border-b border-amber-100 bg-amber-50/70 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div>
                <h3 className="text-sm font-bold text-amber-950">Name Matching &amp; Gap Check</h3>
                <p className="text-xs text-amber-900/80">Sheet achievement versus Till Date sales achievement. Variance is Till Date minus sheet; amounts shown in exact BDT and Cr.</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 text-[10px] font-semibold tabular-nums">
              <span className="rounded-full bg-white px-2.5 py-1 text-rose-700">{unmatchedCount} unmatched</span>
              <span className="rounded-full bg-white px-2.5 py-1 text-amber-800">{varianceCount} with variance</span>
              <span className="rounded-full bg-white px-2.5 py-1 text-slate-700">{flaggedCount} flagged</span>
            </div>
          </div>
          <div className="mt-3">{searchField(diagnosticSearch, setDiagnosticSearch, 'Search account or brand…')}</div>
        </div>
        <div className="overflow-auto bi-scroll max-h-[360px]">
          <table className="min-w-full border-collapse text-xs">
            <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-slate-500">
              <tr>
                <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase">Type / Name</th>
                <th className="px-3 py-2 text-center text-[10px] font-semibold uppercase">Match</th>
                <th className="px-3 py-2 text-right text-[10px] font-semibold uppercase">Sheet Achievement</th>
                <th className="px-3 py-2 text-right text-[10px] font-semibold uppercase">Till Date Achievement</th>
                <th className="px-3 py-2 text-right text-[10px] font-semibold uppercase">Variance · BDT / Cr</th>
                <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase">Flags</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {filteredDiagnostics.map((row, index) => (
                <tr key={`${row.dimension}-${row.name}-${index}`} className={!row.matched ? 'bg-rose-50/50' : row.flags.length ? 'bg-amber-50/30' : 'hover:bg-slate-50'}>
                  <td className="whitespace-nowrap px-3 py-2 font-medium text-slate-900">
                    <span className="mr-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[9px] uppercase text-slate-600">{row.dimension}</span>{row.name}
                  </td>
                  <td className={`px-3 py-2 text-center font-semibold ${row.matched ? 'text-emerald-700' : 'text-rose-700'}`}>{row.matched ? 'Matched' : 'Unmatched'}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right text-slate-600">{exactBdt(row.referenceAchievementBdt)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right text-slate-900">{exactBdt(row.tillDateAchievementBdt)}</td>
                  <td className={`whitespace-nowrap px-3 py-2 text-right font-semibold ${row.varianceBdt === 0 ? 'text-slate-500' : 'text-amber-800'}`}>
                    {row.varianceBdt > 0 ? '+' : ''}{exactBdt(row.varianceBdt)} / {row.varianceCr > 0 ? '+' : ''}{row.varianceCr.toFixed(6)} Cr
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">
                    {row.flags.length ? row.flags.map((flag) => (
                      <span key={flag} className={`mr-1 rounded px-1.5 py-0.5 text-[9px] font-bold ${flag === 'Unmatched' ? 'bg-rose-100 text-rose-700' : flag === 'Credit note' ? 'bg-violet-100 text-violet-700' : 'bg-amber-100 text-amber-800'}`}>{flag}</span>
                    )) : <span className="text-slate-400">—</span>}
                  </td>
                </tr>
              ))}
              {!filteredDiagnostics.length && <tr><td colSpan={6} className="px-3 py-6 text-center text-slate-400">No matching diagnostics.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <details className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
        <summary className="cursor-pointer px-4 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50">
          Existing target rules &amp; column-mapping tools ({targetsSnapshot.targets.length} rows)
        </summary>
        <div className="space-y-6 border-t border-slate-100 p-4">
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
      </details>
    </div>
  );
};
