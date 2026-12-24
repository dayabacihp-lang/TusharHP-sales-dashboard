import * as XLSX from 'xlsx';
import partyMapConfig from './partyMap.json';
import type {
  ColumnMapDiagnostic,
  SalesLineItem,
  TargetRow,
  UndeliveredLineItem,
} from '../types/data';

/**
 * Normalizes any Excel column header by trimming, lowercasing, and removing
 * punctuation/extra whitespace so headers match regardless of casing or spacing.
 */
export function normalizeHeaderKey(raw: string): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/\([^)]*\)/g, (m) => ` ${m.slice(1, -1)} `)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, '');
}

/**
 * Standardizes legal/ERP customer names (e.g. "ACI Logistics Limited (AMK0002)")
 * into unified Key Account party names (e.g. "Shwapno").
 */
export function normalizePartyName(rawName: string, customerCode?: string): string {
  const cleaned = String(rawName ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'Unknown Account';

  const lower = cleaned.toLowerCase();
  const codeLower = String(customerCode ?? '').trim().toLowerCase();

  // Check exact aliases first (handles short names like "Bee" or "CSD")
  const exactMap = partyMapConfig.exactAliases as Record<string, string>;
  const strippedCode = lower.replace(/\s*\([a-z0-9]+\)\s*$/i, '').trim();
  if (exactMap[strippedCode]) return exactMap[strippedCode];
  if (exactMap[lower]) return exactMap[lower];

  // Check canonical substring rules against name and code
  for (const rule of partyMapConfig.canonicalRules) {
    for (const pat of rule.patterns) {
      if (lower.includes(pat) || (codeLower && codeLower === pat)) {
        return rule.canonical;
      }
    }
  }

  // Fallback: remove trailing ERP code like (AMK0012) and normalize spacing
  return cleaned.replace(/\s*\([A-Z0-9]{4,}\)\s*$/i, '').trim() || cleaned;
}

export function normalizeBrandName(rawBrand: string): string {
  const b = String(rawBrand ?? '').replace(/\s+/g, ' ').trim();
  return b || 'Unassigned Brand';
}

export function normalizeMonthString(raw: unknown): string {
  if (raw == null) return 'ALL';
  const s = String(raw).trim();
  if (!s || s.toUpperCase() === 'ALL') return 'ALL';

  // Already YYYY-MM
  if (/^\d{4}-\d{1,2}$/.test(s)) {
    const [y, m] = s.split('-');
    return `${y}-${m.padStart(2, '0')}`;
  }

  // Excel serial date
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const iso = excelSerialToIsoDate(Number(s));
    return iso ? iso.slice(0, 7) : s;
  }

  // Month name + year (e.g. "December 2026" or "Dec-2026" or "Dec 26")
  const monthNames = [
    'jan', 'feb', 'mar', 'apr', 'may', 'jun',
    'jul', 'aug', 'sep', 'oct', 'nov', 'dec',
  ];
  const mMatch = s.toLowerCase().match(/([a-z]{3,9})[\s\-/]*(\d{2,4})/);
  if (mMatch) {
    const idx = monthNames.findIndex((mn) => mMatch[1].startsWith(mn));
    if (idx >= 0) {
      let y = mMatch[2];
      if (y.length === 2) y = `20${y}`;
      return `${y}-${String(idx + 1).padStart(2, '0')}`;
    }
  }

  return s;
}

export function parseNumber(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (raw == null) return 0;
  const cleaned = String(raw).replace(/,/g, '').replace(/\s+/g, '').trim();
  if (!cleaned || cleaned === '-') return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

export function excelSerialToIsoDate(serial: number): string | null {
  if (!Number.isFinite(serial) || serial < 20000 || serial > 80000) return null;
  // Excel epoch 1899-12-30 UTC
  const utcDays = Math.floor(serial - 25569);
  const ms = utcDays * 86400 * 1000;
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseFlexibleDate(raw: unknown): string | null {
  if (raw == null || raw === '') return null;
  if (typeof raw === 'number') return excelSerialToIsoDate(raw);
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const d = String(raw.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const s = String(raw).trim();
  if (/^\d{5}(\.\d+)?$/.test(s)) return excelSerialToIsoDate(Number(s));
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return null;
}

const MONTH_NAME_TO_NUM: Record<string, number> = {
  january: 1, jan: 1,
  february: 2, feb: 2,
  march: 3, mar: 3,
  april: 4, apr: 4,
  may: 5,
  june: 6, jun: 6,
  july: 7, jul: 7,
  august: 8, aug: 8,
  september: 9, sep: 9, sept: 9,
  october: 10, oct: 10,
  november: 11, nov: 11,
  december: 12, dec: 12,
};

export function resolveMonthNumber(raw: unknown): number | null {
  if (typeof raw === 'number' && raw >= 1 && raw <= 12) return Math.round(raw);
  const s = String(raw ?? '').trim().toLowerCase();
  if (/^\d{1,2}$/.test(s)) {
    const n = Number(s);
    if (n >= 1 && n <= 12) return n;
  }
  return MONTH_NAME_TO_NUM[s] ?? null;
}

type AliasSpec = Record<string, string[]>;

export const SALES_COLUMN_ALIASES: AliasSpec = {
  invoiceNo: ['invoiceno', 'invoicenumber', 'invno'],
  invoiceType: ['invoicetype', 'invtype', 'type'],
  customerCode: ['customercode', 'custcode', 'partycode'],
  standardizedAccount: ['standardizedaccount', 'stdaccount', 'accountstandardized'],
  customerName: ['customername', 'customernameraw', 'partyname', 'party', 'masteraccountraw'],
  brand: ['brandname', 'brand'],
  category: ['bigcategory', 'category', 'prodcategory'],
  skuCode: ['productcode', 'skucode', 'itemcode'],
  skuName: ['productname', 'skuname', 'itemname', 'sku'],
  packSize: ['packsize', 'pack'],
  date: ['date', 'invoicedate', 'orderdate'],
  yearMonth: ['yearmonth', 'ym', 'monthyear'],
  day: ['days', 'day'],
  month: ['months', 'month'],
  year: ['years', 'year'],
  qty: ['billqty', 'billedqty', 'nsiqty', 'salesqty', 'qty', 'quantity'],
  bonusQty: ['bonusqty', 'bonus'],
  nsi: ['nsi', 'nsivaluebdt', 'nsivalue', 'salesnsi'],
  tp: ['tp', 'netvaluebdt', 'netvalue', 'net', 'tpvalue'],
};

export const UNDELIVERED_COLUMN_ALIASES: AliasSpec = {
  invoiceNo: ['invoiceno', 'invoicenumber', 'invno'],
  invoiceDate: ['invoicedate', 'date', 'orderdate'],
  customerCode: ['customercode', 'custcode', 'partycode'],
  customerName: ['customername', 'partyname', 'party'],
  skuCode: ['productcode', 'skucode', 'itemcode'],
  skuName: ['productname', 'skuname', 'itemname', 'sku'],
  packSize: ['packsize', 'pack'],
  brand: ['brandname', 'brand'],
  undeliveredQty: ['undeliveredqty', 'undelqty', 'pendingqty', 'qty'],
  undeliveredBonusQty: ['undeliveredbonus', 'undeliveredbonusqty', 'bonusqty'],
  undeliveredNsi: ['nsi', 'undeliverednsi', 'nsivalue', 'nsivaluebdt'],
  undeliveredNet: ['undeliverednet', 'netvalue', 'tp', 'net'],
  undeliveredTp: ['undeliveredtp', 'tp', 'tpvalue', 'tradeprice'],
};

export const TARGET_COLUMN_ALIASES: AliasSpec = {
  month: ['month', 'yearmonth', 'period'],
  partyName: ['partyname', 'party', 'customername', 'account', 'standardizedaccount'],
  brand: ['brand', 'brandname'],
  sku: ['sku', 'skucode', 'productcode', 'skuname', 'productname'],
  targetQty: ['targetqty', 'qtytarget', 'targetquantity'],
  targetNsi: ['targetnsi', 'nsitarget', 'targetvalue'],
  targetTp: ['targettp', 'tptarget', 'targetnet'],
};

/**
 * Matches actual sheet headers against canonical field aliases using normalized keys.
 * Returns both a column lookup map and a diagnostic summary.
 */
export function buildColumnResolver(
  headers: string[],
  aliases: AliasSpec,
  source: string,
  sheetName: string,
  rowCount: number
): { map: Record<string, string>; diagnostic: ColumnMapDiagnostic } {
  const normToOriginal = new Map<string, string>();
  for (const h of headers) {
    const clean = String(h ?? '').trim();
    if (!clean) continue;
    const norm = normalizeHeaderKey(clean);
    if (!normToOriginal.has(norm)) {
      normToOriginal.set(norm, clean);
    }
  }

  const map: Record<string, string> = {};
  const usedHeaders = new Set<string>();

  for (const [canonicalField, candidates] of Object.entries(aliases)) {
    for (const candidate of candidates) {
      const normCand = normalizeHeaderKey(candidate);
      const matchedOriginal = normToOriginal.get(normCand);
      if (matchedOriginal) {
        map[canonicalField] = matchedOriginal;
        usedHeaders.add(matchedOriginal);
        break;
      }
    }
  }

  const unmapped = headers
    .map((h) => String(h ?? '').trim())
    .filter((h) => h && !usedHeaders.has(h));

  return {
    map,
    diagnostic: {
      source,
      sheetName,
      totalHeaders: headers.filter((h) => String(h ?? '').trim()).length,
      mapped: { ...map },
      unmapped,
      rowCount,
    },
  };
}

function findSheetByFuzzyName(wb: XLSX.WorkBook, targets: string[]): string | null {
  const normalizedTargets = targets.map(normalizeHeaderKey);
  for (const name of wb.SheetNames) {
    const n = normalizeHeaderKey(name);
    if (normalizedTargets.includes(n)) return name;
  }
  for (const name of wb.SheetNames) {
    const n = normalizeHeaderKey(name);
    if (normalizedTargets.some((t) => n.includes(t) || t.includes(n))) return name;
  }
  return null;
}

function extractSheetRows(ws: XLSX.WorkSheet): {
  headers: string[];
  rows: Array<Record<string, unknown>>;
} {
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
  const headerMatrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
  const headers = (headerMatrix[0] ?? []).map((h) => String(h ?? '').trim());
  return { headers, rows };
}

/**
 * Browser-side SheetJS parser for live drag-and-drop upload of Till Date.xlsx.
 */
export function parseTillDateWorkbook(
  buffer: ArrayBuffer,
  fileName = 'Till Date.xlsx'
): {
  sales: SalesLineItem[];
  undelivered: UndeliveredLineItem[];
  asOfDate: string;
  month: string;
  diagnostics: ColumnMapDiagnostic[];
} {
  const wb = XLSX.read(buffer, { type: 'array' });
  const diagnostics: ColumnMapDiagnostic[] = [];
  const sales: SalesLineItem[] = [];
  const undelivered: UndeliveredLineItem[] = [];

  const salesSheetName = findSheetByFuzzyName(wb, ['Sales Till Date', 'Sales']);
  if (salesSheetName) {
    const { headers, rows } = extractSheetRows(wb.Sheets[salesSheetName]);
    const { map, diagnostic } = buildColumnResolver(
      headers,
      SALES_COLUMN_ALIASES,
      fileName,
      salesSheetName,
      rows.length
    );
    diagnostics.push(diagnostic);

    for (const r of rows) {
      let isoDate = map.date ? parseFlexibleDate(r[map.date]) : null;
      if (!isoDate && map.year && map.month && map.day) {
        const y = parseNumber(r[map.year]);
        const m = resolveMonthNumber(r[map.month]);
        const d = parseNumber(r[map.day]);
        if (y >= 2000 && m && d >= 1 && d <= 31) {
          isoDate = `${y}-${String(m).padStart(2, '0')}-${String(Math.round(d)).padStart(2, '0')}`;
        }
      }
      if (!isoDate) continue;

      const rawParty = String(
        (map.standardizedAccount && r[map.standardizedAccount]) ||
          (map.customerName && r[map.customerName]) ||
          ''
      ).trim();
      const customerCode = String(map.customerCode ? r[map.customerCode] : '').trim();
      const party = normalizePartyName(rawParty, customerCode);
      const qty = map.qty ? parseNumber(r[map.qty]) : 0;
      const bonusQty = map.bonusQty ? parseNumber(r[map.bonusQty]) : 0;
      const nsi = map.nsi ? parseNumber(r[map.nsi]) : 0;
      const tp = map.tp ? parseNumber(r[map.tp]) : nsi;

      if (qty === 0 && bonusQty === 0 && nsi === 0 && tp === 0) continue;

      sales.push({
        date: isoDate,
        yearMonth: isoDate.slice(0, 7),
        day: Number(isoDate.slice(8, 10)),
        party,
        rawParty,
        customerCode,
        brand: normalizeBrandName(String(map.brand ? r[map.brand] : '')),
        category: String(map.category ? r[map.category] : '').trim(),
        skuCode: String(map.skuCode ? r[map.skuCode] : '').trim(),
        skuName: String(map.skuName ? r[map.skuName] : '').trim(),
        packSize: String(map.packSize ? r[map.packSize] : '').trim(),
        invoiceNo: String(map.invoiceNo ? r[map.invoiceNo] : '').trim(),
        invoiceType: String(map.invoiceType ? r[map.invoiceType] : 'Sales').trim() || 'Sales',
        qty,
        bonusQty,
        nsi,
        tp,
      });
    }
  }

  const undelSheetName = findSheetByFuzzyName(wb, ['Undelivered Till Date', 'Undelivered']);
  if (undelSheetName) {
    const { headers, rows } = extractSheetRows(wb.Sheets[undelSheetName]);
    const { map, diagnostic } = buildColumnResolver(
      headers,
      UNDELIVERED_COLUMN_ALIASES,
      fileName,
      undelSheetName,
      rows.length
    );
    diagnostics.push(diagnostic);

    for (const r of rows) {
      const isoDate = map.invoiceDate ? parseFlexibleDate(r[map.invoiceDate]) : null;
      if (!isoDate) continue;

      const rawParty = String(map.customerName ? r[map.customerName] : '').trim();
      const customerCode = String(map.customerCode ? r[map.customerCode] : '').trim();
      const party = normalizePartyName(rawParty, customerCode);
      const undeliveredQty = map.undeliveredQty ? parseNumber(r[map.undeliveredQty]) : 0;
      const undeliveredBonusQty = map.undeliveredBonusQty
        ? parseNumber(r[map.undeliveredBonusQty])
        : 0;
      const undeliveredNsi = map.undeliveredNsi ? parseNumber(r[map.undeliveredNsi]) : 0;
      const undeliveredNet = map.undeliveredNet ? parseNumber(r[map.undeliveredNet]) : undeliveredNsi;
      const undeliveredTp = map.undeliveredTp ? parseNumber(r[map.undeliveredTp]) : undeliveredNet;

      if (
        undeliveredQty === 0 &&
        undeliveredBonusQty === 0 &&
        undeliveredNsi === 0 &&
        undeliveredNet === 0 &&
        undeliveredTp === 0
      ) {
        continue;
      }

      undelivered.push({
        date: isoDate,
        yearMonth: isoDate.slice(0, 7),
        day: Number(isoDate.slice(8, 10)),
        party,
        rawParty,
        customerCode,
        brand: normalizeBrandName(String(map.brand ? r[map.brand] : '')),
        skuCode: String(map.skuCode ? r[map.skuCode] : '').trim(),
        skuName: String(map.skuName ? r[map.skuName] : '').trim(),
        packSize: String(map.packSize ? r[map.packSize] : '').trim(),
        invoiceNo: String(map.invoiceNo ? r[map.invoiceNo] : '').trim(),
        undeliveredQty,
        undeliveredBonusQty,
        undeliveredNsi,
        undeliveredNet,
        undeliveredTp,
      });
    }
  }

  let maxDate = '';
  for (const s of sales) if (s.date > maxDate) maxDate = s.date;
  for (const u of undelivered) if (u.date > maxDate) maxDate = u.date;

  const fallbackDate = maxDate || new Date().toISOString().slice(0, 10);
  return {
    sales,
    undelivered,
    asOfDate: fallbackDate,
    month: fallbackDate.slice(0, 7),
    diagnostics,
  };
}

/**
 * Browser-side SheetJS parser for live drag-and-drop upload of Target_Setup.xlsx.
 */
export function parseTargetSetupWorkbook(
  buffer: ArrayBuffer,
  fileName = 'Target_Setup.xlsx'
): {
  targets: TargetRow[];
  sheetName: string;
  diagnostic: ColumnMapDiagnostic;
} {
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetName = findSheetByFuzzyName(wb, ['Targets', 'Target']) ?? wb.SheetNames[0];
  const { headers, rows } = extractSheetRows(wb.Sheets[sheetName]);
  const { map, diagnostic } = buildColumnResolver(
    headers,
    TARGET_COLUMN_ALIASES,
    fileName,
    sheetName,
    rows.length
  );

  const targets: TargetRow[] = [];
  for (const r of rows) {
    const month = normalizeMonthString(map.month ? r[map.month] : 'ALL');
    const rawParty = String(map.partyName ? r[map.partyName] : 'ALL').trim();
    const partyName =
      !rawParty || rawParty.toUpperCase() === 'ALL' ? 'ALL' : normalizePartyName(rawParty);
    const rawBrand = String(map.brand ? r[map.brand] : 'ALL').trim();
    const brand = !rawBrand || rawBrand.toUpperCase() === 'ALL' ? 'ALL' : normalizeBrandName(rawBrand);
    const rawSku = String(map.sku ? r[map.sku] : 'ALL').trim();
    const sku = !rawSku || rawSku.toUpperCase() === 'ALL' ? 'ALL' : rawSku;

    const targetQty = map.targetQty ? parseNumber(r[map.targetQty]) : 0;
    const targetNsi = map.targetNsi ? parseNumber(r[map.targetNsi]) : 0;
    const targetTp = map.targetTp ? parseNumber(r[map.targetTp]) : 0;

    if (targetQty === 0 && targetNsi === 0 && targetTp === 0) continue;

    targets.push({
      month,
      partyName,
      brand,
      sku,
      targetQty,
      targetNsi,
      targetTp,
    });
  }

  return { targets, sheetName, diagnostic };
}
