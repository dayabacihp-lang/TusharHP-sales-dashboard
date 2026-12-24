import React, { useState } from 'react';
import { Upload, X, FileSpreadsheet, CheckCircle2, AlertCircle } from 'lucide-react';
import { parseTargetSetupWorkbook, parseTillDateWorkbook } from '../lib/columnMapper';
import type { MtdSnapshot, TargetsSnapshot } from '../types/data';

interface UploadModalProps {
  open: boolean;
  onClose: () => void;
  onUpdateMtd: (snapshot: MtdSnapshot) => void;
  onUpdateTargets: (snapshot: TargetsSnapshot) => void;
}

export const UploadModal: React.FC<UploadModalProps> = ({
  open,
  onClose,
  onUpdateMtd,
  onUpdateTargets,
}) => {
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const handleTillDateFile = async (file: File) => {
    setBusy(true);
    setStatus(null);
    try {
      const buf = await file.arrayBuffer();
      const parsed = parseTillDateWorkbook(buf, file.name);
      if (parsed.sales.length === 0 && parsed.undelivered.length === 0) {
        throw new Error(
          'No valid rows found. Ensure sheets are named "Sales Till Date" and/or "Undelivered Till Date".'
        );
      }
      onUpdateMtd({
        generatedAt: new Date().toISOString(),
        asOfDate: parsed.asOfDate,
        month: parsed.month,
        sourceFile: file.name,
        salesCount: parsed.sales.length,
        undeliveredCount: parsed.undelivered.length,
        undeliveredTpTotal: parsed.undelivered.reduce((total, row) => total + row.undeliveredTp, 0),
        diagnostics: parsed.diagnostics,
        sales: parsed.sales,
        undelivered: parsed.undelivered,
      });
      setStatus({
        type: 'ok',
        msg: `Loaded ${parsed.sales.length.toLocaleString()} Sales rows and ${parsed.undelivered.length.toLocaleString()} Undelivered rows.`,
      });
    } catch (e) {
      setStatus({ type: 'err', msg: e instanceof Error ? e.message : 'Failed to parse workbook.' });
    } finally {
      setBusy(false);
    }
  };

  const handleTargetsFile = async (file: File) => {
    setBusy(true);
    setStatus(null);
    try {
      const buf = await file.arrayBuffer();
      const parsed = parseTargetSetupWorkbook(buf, file.name);
      if (parsed.targets.length === 0) {
        throw new Error(
          'No target rows found. Ensure the sheet has columns: Month, Party Name, Brand, SKU, Target_QTY, Target_NSI, Target_TP.'
        );
      }
      onUpdateTargets({
        generatedAt: new Date().toISOString(),
        sourceFile: file.name,
        sheetName: parsed.sheetName,
        isScaffoldedBaseline: false,
        note: `Uploaded directly in browser from ${file.name} (${parsed.targets.length} rows).`,
        targets: parsed.targets,
        accountWiseTargets: [],
        accountWiseTargetTotalBdt: 0,
        brandWiseTargets: [],
        accountWiseCollection: [],
        matchingDiagnostics: [],
        setupSheetNames: {},
      });
      setStatus({
        type: 'ok',
        msg: `Loaded ${parsed.targets.length} target rows from "${parsed.sheetName}" sheet.`,
      });
    } catch (e) {
      setStatus({ type: 'err', msg: e instanceof Error ? e.message : 'Failed to parse targets workbook.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <FileSpreadsheet className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Import Excel Data</h3>
              <p className="text-xs text-slate-500">Parsed locally in your browser via SheetJS</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Till Date.xlsx */}
          <label className="block cursor-pointer rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/60 p-4 transition hover:border-blue-400 hover:bg-blue-50/40">
            <input
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              disabled={busy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleTillDateFile(f);
                e.currentTarget.value = '';
              }}
            />
            <div className="flex items-start gap-3">
              <Upload className="mt-0.5 h-5 w-5 text-blue-600 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-slate-900">Upload Till Date.xlsx</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Sheets: <code className="rounded bg-slate-200/70 px-1">Sales Till Date</code> &{' '}
                  <code className="rounded bg-slate-200/70 px-1">Undelivered Till Date</code>.
                  Headers are matched flexibly (case/space-insensitive).
                </p>
              </div>
            </div>
          </label>

          {/* Target_Setup.xlsx */}
          <label className="block cursor-pointer rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/60 p-4 transition hover:border-emerald-400 hover:bg-emerald-50/40">
            <input
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              disabled={busy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleTargetsFile(f);
                e.currentTarget.value = '';
              }}
            />
            <div className="flex items-start gap-3">
              <Upload className="mt-0.5 h-5 w-5 text-emerald-600 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-slate-900">Upload Target_Setup.xlsx</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Sheet: <code className="rounded bg-slate-200/70 px-1">Targets</code> with columns:{' '}
                  Month, Party Name, Brand, SKU, Target_QTY, Target_NSI, Target_TP. Supports{' '}
                  <code className="rounded bg-slate-200/70 px-1">ALL</code> wildcards.
                </p>
              </div>
            </div>
          </label>

          {status && (
            <div
              className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs ${
                status.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              {status.type === 'ok' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              )}
              <span>{status.msg}</span>
            </div>
          )}

          <p className="text-[11px] text-slate-400">
            Tip: To persist changes into the default snapshot files on disk, replace the `.xlsx`
            files in the workspace and run <code className="rounded bg-slate-100 px-1 text-slate-600">npm run sync-data</code>.
          </p>
        </div>
      </div>
    </div>
  );
};
