import * as XLSX from 'xlsx';
import partyMapConfig from './partyMap.json';
import type {
  AccountCollectionRow,
  AccountWiseTargetViewRow,
  BrandWiseTargetViewRow,
  ColumnMapDiagnostic,
  SalesLineItem,
  TargetMatchingDiagnostic,
  TargetRow,
  TargetsSnapshot,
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

const BRAND_GROUP_MEMBERS: Record<string, string[]> = {
  'baby diaper': ['Twinkle Pant Diaper', 'Twinkle Belt Diaper'],
  'baby feeding solutions': ['Twinkle Baby Feeder', 'Twinkle Feeder Nipple'],
  'baby wipes': ['Twinkle Baby Wipes Jar', 'Twinkle Baby Wipes Pouch'],
  'freedom napkin': ['Freedom Wings', 'Freedom Belt Panty', 'Freedom Popular'],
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
 * Browser-side SheetJS parser for the sales sheets in Data_Source_Updated.xlsx.
 */
export function parseTillDateWorkbook(
  buffer: ArrayBuffer,
  fileName = 'Data_Source_Updated.xlsx'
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
 * Browser-side SheetJS parser for the optional legacy Targets sheet.
 */
export function parseTargetSetupWorkbook(
  buffer: ArrayBuffer,
  fileName = 'Data_Source_Updated.xlsx'
): {
  targets: TargetRow[];
  sheetName: string;
  diagnostic: ColumnMapDiagnostic;
} {
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetName = findSheetByFuzzyName(wb, ['Targets', 'Target']);
  if (!sheetName) {
    return {
      targets: [],
      sheetName: 'Not present',
      diagnostic: {
        source: fileName,
        sheetName: 'Not present',
        totalHeaders: 0,
        mapped: {},
        unmapped: [],
        rowCount: 0,
      },
    };
  }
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

export function parseDashboardWorkbook(
  buffer: ArrayBuffer,
  fileName = 'Data_Source_Updated.xlsx'
): {
  mtd: ReturnType<typeof parseTillDateWorkbook>;
  targets: Omit<TargetsSnapshot, 'generatedAt'>;
} {
  const mtd = parseTillDateWorkbook(buffer, fileName);
  const wb = XLSX.read(buffer, { type: 'array' });
  const accountSheetName = findSheetByFuzzyName(wb, ['Account Wise Tgt Vs Ach']);
  const brandSheetName = findSheetByFuzzyName(wb, ['Brand Wise']);
  const collectionSheetName = findSheetByFuzzyName(wb, ['Account Wise Collection']);
  if (!accountSheetName || !brandSheetName) {
    const missing = [
      !accountSheetName ? 'Account Wise Tgt Vs Ach' : null,
      !brandSheetName ? 'Brand Wise' : null,
    ].filter(Boolean);
    throw new Error(`Data_Source_Updated.xlsx is missing required sheets: ${missing.join(', ')}`);
  }

  const rowsFrom = (sheetName: string | null) =>
    sheetName ? extractSheetRows(wb.Sheets[sheetName]).rows : [];
  const findValue = (row: Record<string, unknown>, candidates: string[]) => {
    const normalized = Object.fromEntries(
      Object.entries(row).map(([key, value]) => [normalizeHeaderKey(key), value])
    );
    for (const candidate of candidates) {
      const key = normalizeHeaderKey(candidate);
      if (Object.prototype.hasOwnProperty.call(normalized, key)) return normalized[key];
    }
    return undefined;
  };
  const round2 = (value: number) => Math.round(value * 100) / 100;
  const excludeTotal = (name: string) => !/^(grand\s*total|total)$/i.test(name.trim());
  const normalizeMatchKey = (value: string) => value.replace(/\s+/g, ' ').trim().toLowerCase();
  const relatedBrandKeys = (brand: string) => {
    const key = normalizeMatchKey(brand);
    const group = BRAND_GROUP_MEMBERS[key];
    if (group) return group.map(normalizeMatchKey);
    for (const members of Object.values(BRAND_GROUP_MEMBERS)) {
      if (members.some((member) => normalizeMatchKey(member) === key)) return [key];
    }
    return [key];
  };

  const salesByAccount = new Map<string, { nsi: number; creditNoteNsi: number }>();
  for (const line of mtd.sales) {
    const key = normalizeMatchKey(normalizePartyName(line.party, line.customerCode));
    const current = salesByAccount.get(key) ?? { nsi: 0, creditNoteNsi: 0 };
    current.nsi += line.nsi;
    if (/credit/i.test(line.invoiceType) || line.nsi < 0) current.creditNoteNsi += line.nsi;
    salesByAccount.set(key, current);
  }
  const undeliveredByAccount = new Map<string, number>();
  for (const line of mtd.undelivered) {
    const key = normalizeMatchKey(normalizePartyName(line.party, line.customerCode));
    undeliveredByAccount.set(key, (undeliveredByAccount.get(key) ?? 0) + line.undeliveredNsi);
  }

  const accountWiseTargets: AccountWiseTargetViewRow[] = rowsFrom(accountSheetName)
    .map((row) => {
      const partyName = String(
        findValue(row, ['Party Name', 'Party Name/Key Account', 'Key Account', 'Account', 'Customer Name']) ?? ''
      ).trim();
      if (!partyName || !excludeTotal(partyName)) return null;
      const key = normalizeMatchKey(normalizePartyName(partyName));
      const sales = salesByAccount.get(key);
      return {
        partyName,
        targetBdt: parseNumber(findValue(row, ['Target'])),
        referenceAchievementBdt: parseNumber(findValue(row, ['NSI', 'Achievement'])),
        salesBdt: parseNumber(findValue(row, ['NSI', 'Achievement'])),
        undeliveredBdt: parseNumber(findValue(row, ['Undelivered'])),
        creditNoteBdt: round2(sales?.creditNoteNsi ?? 0),
        matched: salesByAccount.has(key) || undeliveredByAccount.has(key),
      };
    })
    .filter((row): row is AccountWiseTargetViewRow => row !== null);

  const salesByBrand = new Map<string, { nsi: number; creditNoteNsi: number }>();
  for (const line of mtd.sales) {
    const key = normalizeMatchKey(line.brand);
    const current = salesByBrand.get(key) ?? { nsi: 0, creditNoteNsi: 0 };
    current.nsi += line.nsi;
    if (/credit/i.test(line.invoiceType) || line.nsi < 0) current.creditNoteNsi += line.nsi;
    salesByBrand.set(key, current);
  }
  const undeliveredByBrand = new Map<string, number>();
  for (const line of mtd.undelivered) {
    const key = normalizeMatchKey(line.brand);
    undeliveredByBrand.set(key, (undeliveredByBrand.get(key) ?? 0) + line.undeliveredNsi);
  }

  const brandWiseTargets: BrandWiseTargetViewRow[] = rowsFrom(brandSheetName)
    .map((row) => {
      const brandName = String(findValue(row, ['Brand Name', 'Brand']) ?? '').trim();
      if (!brandName || !excludeTotal(brandName)) return null;
      const relatedKeys = relatedBrandKeys(brandName);
      const nsi = parseNumber(findValue(row, ['NSI', 'Achievement']));
      return {
        brandName,
        targetBdt: parseNumber(findValue(row, ['Target'])),
        referenceAchievementBdt: nsi,
        salesBdt: nsi,
        undeliveredBdt: parseNumber(findValue(row, ['Undelivered NSI', 'Undelivered'])),
        creditNoteBdt: round2(
          relatedKeys.reduce((total, relatedKey) => total + (salesByBrand.get(relatedKey)?.creditNoteNsi ?? 0), 0)
        ),
        matched: relatedKeys.some(
          (relatedKey) => salesByBrand.has(relatedKey) || undeliveredByBrand.has(relatedKey)
        ),
      };
    })
    .filter((row): row is BrandWiseTargetViewRow => row !== null);

  const matchingDiagnostics: TargetMatchingDiagnostic[] = [];
  for (const [dimension, rows] of [
    ['account', accountWiseTargets],
    ['brand', brandWiseTargets],
  ] as const) {
    for (const row of rows) {
      const isAccount = 'partyName' in row;
      const name = isAccount ? row.partyName : row.brandName;
      const tillDateAchievementBdt = isAccount
        ? salesByAccount.get(normalizeMatchKey(normalizePartyName(row.partyName)))?.nsi ?? 0
        : relatedBrandKeys(row.brandName).reduce(
            (total, relatedKey) => total + (salesByBrand.get(relatedKey)?.nsi ?? 0),
            0
          );
      const varianceBdt = round2(tillDateAchievementBdt - row.referenceAchievementBdt);
      const flags: string[] = [];
      if (!row.matched) flags.push('Unmatched');
      if (varianceBdt !== 0 && Math.abs(varianceBdt) <= 1) flags.push('Rounding');
      if (row.creditNoteBdt !== 0) flags.push('Credit note');
      matchingDiagnostics.push({
        dimension,
        name,
        matched: row.matched,
        referenceAchievementBdt: round2(row.referenceAchievementBdt),
        tillDateAchievementBdt: round2(tillDateAchievementBdt),
        varianceBdt,
        varianceCr: varianceBdt / 10_000_000,
        creditNoteBdt: row.creditNoteBdt,
        flags,
      });
    }
  }

  const accountWiseCollection: AccountCollectionRow[] = rowsFrom(collectionSheetName)
    .map((row) => ({
      partyName: String(
        findValue(row, ['Party Name', 'Party Name/Key Account', 'Key Account', 'Account', 'Customer Name']) ?? ''
      ).trim(),
      collectionBdt: (() => {
        const value = findValue(row, ['Collection Till Date', 'Collection']);
        return value == null || value === '' ? null : parseNumber(value);
      })(),
    }))
    .filter((row) => row.partyName && excludeTotal(row.partyName));

  const legacyTargets = parseTargetSetupWorkbook(buffer, fileName);
  return {
    mtd,
    targets: {
      sourceFile: fileName,
      sheetName: legacyTargets.sheetName,
      isScaffoldedBaseline: false,
      note: legacyTargets.sheetName === 'Not present'
        ? 'Legacy "Targets" sheet not present; PREVIEW monthly target uses "Account Wise Tgt Vs Ach".'
        : `Loaded from ${fileName} ("Targets" sheet).`,
      targets: legacyTargets.targets,
      accountWiseTargets,
      accountWiseTargetTotalBdt: round2(
        accountWiseTargets.reduce((total, row) => total + row.targetBdt, 0)
      ),
      brandWiseTargets,
      accountWiseCollection,
      matchingDiagnostics,
      setupSheetNames: {
        'Account Wise Tgt Vs Ach': accountSheetName,
        'Brand Wise': brandSheetName,
        'Account Wise Collection': collectionSheetName ?? 'Not present',
      },
    },
  };
}
