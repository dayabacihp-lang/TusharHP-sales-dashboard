import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import XLSX from 'xlsx';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'public', 'data');
const SRC = process.env.DASHBOARD_SRC || ROOT;
const DATA_SOURCE_PATH = path.join(SRC, 'Data_Source_Updated.xlsx');
const HISTORY_ROOT = path.join(SRC, "Sales Data_July'2025 to Dec'2026");
const PARTY_MAP_PATH = path.join(ROOT, 'src', 'lib', 'partyMap.json');

const partyMapConfig = JSON.parse(fs.readFileSync(PARTY_MAP_PATH, 'utf8'));

function normalizeHeaderKey(raw) {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/\([^)]*\)/g, (m) => ` ${m.slice(1, -1)} `)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, '');
}

function normalizePartyName(rawName, customerCode = '') {
  const cleaned = String(rawName ?? '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Unknown Account';
  const lower = cleaned.toLowerCase();
  const codeLower = String(customerCode ?? '').trim().toLowerCase();
  const strippedCode = lower.replace(/\s*\([a-z0-9]+\)\s*$/i, '').trim();
  if (partyMapConfig.exactAliases[strippedCode]) return partyMapConfig.exactAliases[strippedCode];
  if (partyMapConfig.exactAliases[lower]) return partyMapConfig.exactAliases[lower];
  for (const rule of partyMapConfig.canonicalRules) {
    for (const pat of rule.patterns) {
      if (lower.includes(pat) || (codeLower && codeLower === pat)) {
        return rule.canonical;
      }
    }
  }
  return cleaned.replace(/\s*\([A-Z0-9]{4,}\)\s*$/i, '').trim() || cleaned;
}

function normalizeBrandName(raw) {
  const b = String(raw ?? '').replace(/\s+/g, ' ').trim();
  return b || 'Unassigned Brand';
}

function parseNumber(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (raw == null) return 0;
  const cleaned = String(raw).replace(/,/g, '').replace(/\s+/g, '').trim();
  if (!cleaned || cleaned === '-') return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function excelSerialToIsoDate(serial) {
  if (!Number.isFinite(serial) || serial < 20000 || serial > 80000) return null;
  const utcDays = Math.floor(serial - 25569);
  const d = new Date(utcDays * 86400 * 1000);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseFlexibleDate(raw) {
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
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
  }
  return null;
}

const MONTH_NAME_MAP = {
  january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3,
  april: 4, apr: 4, may: 5, june: 6, jun: 6, july: 7, jul: 7,
  august: 8, aug: 8, september: 9, sep: 9, sept: 9,
  october: 10, oct: 10, november: 11, nov: 11, december: 12, dec: 12,
};

function resolveMonthNumber(raw) {
  if (typeof raw === 'number' && raw >= 1 && raw <= 12) return Math.round(raw);
  const s = String(raw ?? '').trim().toLowerCase();
  if (/^\d{1,2}$/.test(s)) {
    const n = Number(s);
    if (n >= 1 && n <= 12) return n;
  }
  return MONTH_NAME_MAP[s] ?? null;
}

function normalizeMonthString(raw) {
  if (raw == null) return 'ALL';
  const s = String(raw).trim();
  if (!s || s.toUpperCase() === 'ALL') return 'ALL';
  if (/^\d{4}-\d{1,2}$/.test(s)) {
    const [y, m] = s.split('-');
    return `${y}-${m.padStart(2, '0')}`;
  }
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const iso = excelSerialToIsoDate(Number(s));
    return iso ? iso.slice(0, 7) : s;
  }
  const monthNames = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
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

function buildColumnResolver(headers, aliases, source, sheetName, rowCount) {
  const normToOrig = new Map();
  for (const h of headers) {
    const clean = String(h ?? '').trim();
    if (!clean) continue;
    const norm = normalizeHeaderKey(clean);
    if (!normToOrig.has(norm)) normToOrig.set(norm, clean);
  }
  const map = {};
  const used = new Set();
  for (const [field, candidates] of Object.entries(aliases)) {
    for (const c of candidates) {
      const matched = normToOrig.get(normalizeHeaderKey(c));
      if (matched) {
        map[field] = matched;
        used.add(matched);
        break;
      }
    }
  }
  const unmapped = headers.map((h) => String(h ?? '').trim()).filter((h) => h && !used.has(h));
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

const SALES_ALIASES = {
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

const UNDELIVERED_ALIASES = {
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

const TARGET_ALIASES = {
  month: ['month', 'yearmonth', 'period'],
  partyName: ['partyname', 'party', 'customername', 'account', 'standardizedaccount'],
  brand: ['brand', 'brandname'],
  sku: ['sku', 'skucode', 'productcode', 'skuname', 'productname'],
  targetQty: ['targetqty', 'qtytarget', 'targetquantity'],
  targetNsi: ['targetnsi', 'nsitarget', 'targetvalue'],
  targetTp: ['targettp', 'tptarget', 'targetnet'],
};

function readWorkbookSafe(filePath) {
  // Read into buffer with ReadStream to gracefully tolerate Excel locks
  const buf = fs.readFileSync(filePath);
  return XLSX.read(buf, { type: 'buffer' });
}

function getSheetData(ws) {
  const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });
  const headerMatrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  const headers = (headerMatrix[0] ?? []).map((h) => String(h ?? '').trim());
  return { headers, rows };
}

function findSheet(wb, candidates) {
  const normCands = candidates.map(normalizeHeaderKey);
  for (const name of wb.SheetNames) {
    if (normCands.includes(normalizeHeaderKey(name))) return name;
  }
  for (const name of wb.SheetNames) {
    const n = normalizeHeaderKey(name);
    if (normCands.some((c) => n.includes(c) || c.includes(n))) return name;
  }
  return null;
}

function getFyLabel(yearMonth) {
  const y = Number(yearMonth.slice(0, 4));
  const m = Number(yearMonth.slice(5, 7));
  return m >= 7 ? `FY ${y}-${String(y + 1).slice(2)}` : `FY ${y - 1}-${String(y).slice(2)}`;
}

function walkXlsxFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('~$')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkXlsxFiles(full));
    else if (entry.name.toLowerCase().endsWith('.xlsx')) out.push(full);
  }
  return out.sort();
}

function inferYearMonthFromFileName(fileName) {
  const tokens = path.basename(fileName).toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(/\s+/);
  const year = tokens.find((token) => /^20\d{2}$/.test(token));
  const month = tokens.find((token) => MONTH_NAME_MAP[token]);
  if (!year || !month) return null;
  return `${year}-${String(MONTH_NAME_MAP[month]).padStart(2, '0')}`;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function normalizeMatchKey(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
}

const BRAND_GROUP_MEMBERS = {
  'baby diaper': ['Twinkle Pant Diaper', 'Twinkle Belt Diaper'],
  'baby feeding solutions': ['Twinkle Baby Feeder', 'Twinkle Feeder Nipple'],
  'baby wipes': ['Twinkle Baby Wipes Jar', 'Twinkle Baby Wipes Pouch'],
  'freedom napkin': ['Freedom Wings', 'Freedom Belt Panty', 'Freedom Popular'],
};

function brandMatchKey(value) {
  return normalizeMatchKey(value);
}

function groupedBrandKeys(value) {
  const key = brandMatchKey(value);
  const group = BRAND_GROUP_MEMBERS[key];
  if (group) return group.map(brandMatchKey);
  for (const [groupKey, members] of Object.entries(BRAND_GROUP_MEMBERS)) {
    if (members.some((member) => brandMatchKey(member) === key)) return [key];
    if (brandMatchKey(groupKey) === key) return members.map(brandMatchKey);
  }
  return [key];
}

function getDhakaPace() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const year = Number(parts.find((part) => part.type === 'year')?.value);
  const month = Number(parts.find((part) => part.type === 'month')?.value);
  const day = Number(parts.find((part) => part.type === 'day')?.value);
  if (!year || !month || !day) {
    throw new Error("Could not determine today's date in Asia/Dhaka.");
  }
  const totalDaysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const daysElapsed = Math.min(day, totalDaysInMonth);
  return {
    asOfDate: `${year}-${String(month).padStart(2, '0')}-${String(daysElapsed).padStart(2, '0')}`,
    daysElapsed,
    totalDaysInMonth,
    daysRemaining: Math.max(0, totalDaysInMonth - daysElapsed),
    timeElapsedPct: daysElapsed / totalDaysInMonth,
  };
}

function buildSetupViews(wb, mtdSnapshot) {
  const requiredSheets = ['Account Wise Tgt Vs Ach', 'Brand Wise'];
  const optionalSheets = ['Account Wise Collection', 'Brand Wise_Tushar'];
  const sheetNames = Object.fromEntries(
    [...requiredSheets, ...optionalSheets].map((name) => [name, findSheet(wb, [name])])
  );
  const missingSheets = requiredSheets.filter((name) => !sheetNames[name]);
  if (missingSheets.length) {
    throw new Error(`Data_Source_Updated.xlsx is missing required sheets: ${missingSheets.join(', ')}`);
  }

  const rowsFrom = (sheetName) =>
    sheetNames[sheetName] ? getSheetData(wb.Sheets[sheetNames[sheetName]]).rows : [];
  const normalizedHeaders = (row) =>
    Object.fromEntries(Object.entries(row).map(([key, value]) => [normalizeHeaderKey(key), value]));
  const findValue = (row, candidates) => {
    const normalized = normalizedHeaders(row);
    for (const candidate of candidates) {
      const key = normalizeHeaderKey(candidate);
      if (Object.prototype.hasOwnProperty.call(normalized, key)) return normalized[key];
    }
    return undefined;
  };
  const excludeTotal = (name) => !/^(grand\s*total|total)$/i.test(String(name ?? '').trim());

  const salesByAccount = new Map();
  for (const line of mtdSnapshot.sales) {
    const key = normalizeMatchKey(normalizePartyName(line.party, line.customerCode));
    const current = salesByAccount.get(key) ?? { nsi: 0, creditNoteNsi: 0, count: 0 };
    current.nsi += line.nsi;
    if (/credit/i.test(line.invoiceType) || line.nsi < 0) current.creditNoteNsi += line.nsi;
    current.count += 1;
    salesByAccount.set(key, current);
  }
  const undeliveredByAccount = new Map();
  for (const line of mtdSnapshot.undelivered) {
    const key = normalizeMatchKey(normalizePartyName(line.party, line.customerCode));
    undeliveredByAccount.set(
      key,
      (undeliveredByAccount.get(key) ?? 0) + line.undeliveredNsi
    );
  }

  const accountWiseTargets = rowsFrom('Account Wise Tgt Vs Ach')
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
    .filter(Boolean);

  const tusharPartySourceRows = rowsFrom('Account Wise Tgt Vs Ach')
    .map((row) => ({
      partyName: String(
        findValue(row, ['Party Name', 'Party Name/Key Account', 'Key Account', 'Account', 'Customer Name']) ?? ''
      ).trim(),
      partyOwner: String(findValue(row, ['Party Owner']) ?? '').trim(),
      targetBdt: parseNumber(findValue(row, ['Target'])),
    }))
    .filter(
      (row) =>
        row.partyName &&
        excludeTotal(row.partyName) &&
        row.partyOwner.toLowerCase() === 'tushar'
    );
  const tusharPartyKeys = new Set(
    tusharPartySourceRows.map((row) =>
      normalizeMatchKey(normalizePartyName(row.partyName))
    )
  );
  const emptyAmounts = () => ({ nsi: 0, qty: 0, tp: 0 });
  const tusharSalesByParty = new Map();
  const tusharUndeliveredByParty = new Map();
  const tusharSalesByBrand = new Map();
  const tusharUndeliveredByBrand = new Map();
  const addAmounts = (map, key, amounts) => {
    const current = map.get(key) ?? emptyAmounts();
    current.nsi += amounts.nsi;
    current.qty += amounts.qty;
    current.tp += amounts.tp;
    map.set(key, current);
  };

  for (const line of mtdSnapshot.sales) {
    const partyKey = normalizeMatchKey(normalizePartyName(line.party, line.customerCode));
    if (!tusharPartyKeys.has(partyKey)) continue;
    addAmounts(tusharSalesByParty, partyKey, {
      nsi: line.nsi,
      qty: line.qty,
      tp: line.tp,
    });
    addAmounts(tusharSalesByBrand, brandMatchKey(line.brand), {
      nsi: line.nsi,
      qty: line.qty,
      tp: line.tp,
    });
  }
  for (const line of mtdSnapshot.undelivered) {
    const partyKey = normalizeMatchKey(normalizePartyName(line.party, line.customerCode));
    if (!tusharPartyKeys.has(partyKey)) continue;
    addAmounts(tusharUndeliveredByParty, partyKey, {
      nsi: line.undeliveredNsi,
      qty: line.undeliveredQty,
      tp: line.undeliveredTp,
    });
    addAmounts(tusharUndeliveredByBrand, brandMatchKey(line.brand), {
      nsi: line.undeliveredNsi,
      qty: line.undeliveredQty,
      tp: line.undeliveredTp,
    });
  }

  const tusharParties = tusharPartySourceRows.map((row) => {
    const key = normalizeMatchKey(normalizePartyName(row.partyName));
    const sales = tusharSalesByParty.get(key) ?? emptyAmounts();
    const undelivered = tusharUndeliveredByParty.get(key) ?? emptyAmounts();
    return {
      partyName: row.partyName,
      targetBdt: row.targetBdt,
      salesNsi: round2(sales.nsi),
      salesQty: round2(sales.qty),
      salesTp: round2(sales.tp),
      undeliveredNsi: round2(undelivered.nsi),
      undeliveredQty: round2(undelivered.qty),
      undeliveredTp: round2(undelivered.tp),
      matched: tusharSalesByParty.has(key) || tusharUndeliveredByParty.has(key),
    };
  });
  const sumTushar = (key) =>
    tusharParties.reduce((total, row) => total + row[key], 0);
  const tusharTotals = {
    targetNsi: round2(sumTushar('targetBdt')),
    salesNsi: round2(sumTushar('salesNsi')),
    salesQty: round2(sumTushar('salesQty')),
    salesTp: round2(sumTushar('salesTp')),
    undeliveredNsi: round2(sumTushar('undeliveredNsi')),
    undeliveredQty: round2(sumTushar('undeliveredQty')),
    undeliveredTp: round2(sumTushar('undeliveredTp')),
  };
  const pace = getDhakaPace();
  const combinedNsi = tusharTotals.salesNsi + tusharTotals.undeliveredNsi;
  const achievementPct =
    tusharTotals.targetNsi > 0 ? tusharTotals.salesNsi / tusharTotals.targetNsi : null;
  const combinedAchievementPct =
    tusharTotals.targetNsi > 0 ? combinedNsi / tusharTotals.targetNsi : null;
  const tusharBrandRows = rowsFrom('Brand Wise_Tushar')
    .map((row) => {
      const brandName = String(findValue(row, ['Brand Name', 'BrandName', 'Brand']) ?? '').trim();
      if (!brandName) return null;
      const targetRaw = findValue(row, ['Target']);
      const rowType = /^(grand\s*total|total)$/i.test(brandName)
        ? 'grand_total'
        : Object.prototype.hasOwnProperty.call(BRAND_GROUP_MEMBERS, brandMatchKey(brandName))
          ? 'subtotal'
          : 'brand';
      const brandKeys =
        rowType === 'grand_total'
          ? [...new Set([...tusharSalesByBrand.keys(), ...tusharUndeliveredByBrand.keys()])]
          : groupedBrandKeys(brandName);
      const sales = brandKeys.reduce((total, key) => {
        const amounts = tusharSalesByBrand.get(key);
        return {
          nsi: total.nsi + (amounts?.nsi ?? 0),
          qty: total.qty + (amounts?.qty ?? 0),
          tp: total.tp + (amounts?.tp ?? 0),
        };
      }, emptyAmounts());
      const undelivered = brandKeys.reduce((total, key) => {
        const amounts = tusharUndeliveredByBrand.get(key);
        return {
          nsi: total.nsi + (amounts?.nsi ?? 0),
          qty: total.qty + (amounts?.qty ?? 0),
          tp: total.tp + (amounts?.tp ?? 0),
        };
      }, emptyAmounts());
      const targetBdt = parseNumber(targetRaw);
      const combinedNsi = round2(sales.nsi + undelivered.nsi);
      return {
        brandName,
        rowType,
        targetBdt,
        targetPresent: targetRaw != null && String(targetRaw).trim() !== '',
        salesNsi: round2(sales.nsi),
        salesQty: round2(sales.qty),
        salesTp: round2(sales.tp),
        undeliveredNsi: round2(undelivered.nsi),
        undeliveredQty: round2(undelivered.qty),
        undeliveredTp: round2(undelivered.tp),
        combinedNsi,
        achievementPct: targetBdt > 0 ? combinedNsi / targetBdt : null,
      };
    })
    .filter(Boolean);
  const coveredTusharBrandKeys = new Set(
    tusharBrandRows
      .filter((row) => row.rowType !== 'grand_total')
      .flatMap((row) => groupedBrandKeys(row.brandName))
  );
  const missingBrandRows = [
    ...new Set([
      ...tusharSalesByBrand.keys(),
      ...tusharUndeliveredByBrand.keys(),
    ]),
  ]
    .filter((key) => key && !coveredTusharBrandKeys.has(key))
    .sort();
  const hasMtdActivity = mtdSnapshot.sales.length > 0 || mtdSnapshot.undelivered.length > 0;
  const tusharPerformance = {
    owner: 'Tushar',
    assignedPartyCount: tusharParties.length,
    parties: tusharParties,
    totals: tusharTotals,
    timePass: {
      ...pace,
      targetPaceNsi: round2(tusharTotals.targetNsi * pace.timeElapsedPct),
      achievementPct,
      combinedAchievementPct,
      paceVariancePct:
        combinedAchievementPct === null
          ? null
          : combinedAchievementPct - pace.timeElapsedPct,
      averageDailySalesNsi: round2(tusharTotals.salesNsi / pace.daysElapsed),
      requiredDailyRunRateNsi:
        pace.daysRemaining > 0
          ? round2(Math.max(0, tusharTotals.targetNsi - combinedNsi) / pace.daysRemaining)
          : round2(Math.max(0, tusharTotals.targetNsi - combinedNsi)),
    },
    brandWiseTargets: tusharBrandRows,
    diagnostics: {
      unmatchedParties: tusharParties
        .filter((row) => !row.matched && hasMtdActivity)
        .map((row) => row.partyName),
      noMtdActivityParties: hasMtdActivity
        ? []
        : tusharParties.map((row) => row.partyName),
      missingBrandRows,
      missingBrandTargets: tusharBrandRows
        .filter((row) => row.rowType !== 'grand_total' && !row.targetPresent)
        .map((row) => row.brandName),
      missingBrandSheet: !sheetNames['Brand Wise_Tushar'],
    },
  };

  const salesByBrand = new Map();
  for (const line of mtdSnapshot.sales) {
    const key = brandMatchKey(line.brand);
    const current = salesByBrand.get(key) ?? { nsi: 0, creditNoteNsi: 0, count: 0 };
    current.nsi += line.nsi;
    if (/credit/i.test(line.invoiceType) || line.nsi < 0) current.creditNoteNsi += line.nsi;
    current.count += 1;
    salesByBrand.set(key, current);
  }
  const undeliveredByBrand = new Map();
  for (const line of mtdSnapshot.undelivered) {
    const key = brandMatchKey(line.brand);
    undeliveredByBrand.set(
      key,
      (undeliveredByBrand.get(key) ?? 0) + line.undeliveredNsi
    );
  }
  const brandWiseTargets = rowsFrom('Brand Wise')
    .map((row) => {
      const brandName = String(findValue(row, ['BrandName', 'Brand']) ?? '').trim();
      if (!brandName || !excludeTotal(brandName)) return null;
      const keys = groupedBrandKeys(brandName);
      const hasTillDateMatch = keys.some(
        (key) => salesByBrand.has(key) || undeliveredByBrand.has(key)
      );
      const nsi = parseNumber(findValue(row, ['NSI', 'Achievement']));
      return {
        brandName,
        targetBdt: parseNumber(findValue(row, ['Target'])),
        referenceAchievementBdt: nsi,
        salesBdt: nsi,
        undeliveredBdt: parseNumber(findValue(row, ['Undelivered NSI', 'Undelivered'])),
        creditNoteBdt: round2(
          keys.reduce((total, key) => total + (salesByBrand.get(key)?.creditNoteNsi ?? 0), 0)
        ),
        matched: hasTillDateMatch,
      };
    })
    .filter(Boolean);

  const accountWiseCollection = rowsFrom('Account Wise Collection')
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

  const matchingDiagnostics = [];
  for (const [dimension, rows] of [
    ['account', accountWiseTargets],
    ['brand', brandWiseTargets],
  ]) {
    for (const row of rows) {
      const tillDateAchievementBdt =
        dimension === 'account'
          ? salesByAccount.get(
              normalizeMatchKey(normalizePartyName(row.partyName))
            )?.nsi ?? 0
          : groupedBrandKeys(row.brandName).reduce(
              (total, key) => total + (salesByBrand.get(key)?.nsi ?? 0),
              0
            );
      const varianceBdt = round2(tillDateAchievementBdt - row.referenceAchievementBdt);
      const flags = [];
      if (!row.matched) flags.push('Unmatched');
      if (varianceBdt !== 0 && Math.abs(varianceBdt) <= 1) flags.push('Rounding');
      if (row.creditNoteBdt !== 0) flags.push('Credit note');
      matchingDiagnostics.push({
        dimension,
        name: dimension === 'account' ? row.partyName : row.brandName,
        matched: row.matched,
        referenceAchievementBdt: round2(row.referenceAchievementBdt),
        tillDateAchievementBdt,
        varianceBdt,
        varianceCr: varianceBdt / 10000000,
        creditNoteBdt: row.creditNoteBdt,
        flags,
      });
    }
  }

  return {
    accountWiseTargets,
    accountWiseTargetTotalBdt: round2(
      accountWiseTargets.reduce((total, row) => total + row.targetBdt, 0)
    ),
    brandWiseTargets,
    tusharPerformance,
    accountWiseCollection,
    matchingDiagnostics,
    setupSheetNames: Object.fromEntries(
      Object.entries(sheetNames).map(([name, sheetName]) => [name, sheetName ?? 'Not present'])
    ),
  };
}

function processMtd() {
  console.log('Reading Data_Source_Updated.xlsx...');
  const wb = readWorkbookSafe(DATA_SOURCE_PATH);
  const diagnostics = [];
  const sales = [];
  const undelivered = [];

  const salesSheetName = findSheet(wb, ['Sales Till Date', 'Sales']);
  if (salesSheetName) {
    const { headers, rows } = getSheetData(wb.Sheets[salesSheetName]);
    const { map, diagnostic } = buildColumnResolver(headers, SALES_ALIASES, 'Data_Source_Updated.xlsx', salesSheetName, rows.length);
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

      const rawParty = String((map.standardizedAccount && r[map.standardizedAccount]) || (map.customerName && r[map.customerName]) || '').trim();
      const customerCode = String(map.customerCode ? r[map.customerCode] : '').trim();
      const qty = map.qty ? parseNumber(r[map.qty]) : 0;
      const bonusQty = map.bonusQty ? parseNumber(r[map.bonusQty]) : 0;
      const nsi = map.nsi ? parseNumber(r[map.nsi]) : 0;
      const tp = map.tp ? parseNumber(r[map.tp]) : nsi;
      if (qty === 0 && bonusQty === 0 && nsi === 0 && tp === 0) continue;

      sales.push({
        date: isoDate,
        yearMonth: isoDate.slice(0, 7),
        day: Number(isoDate.slice(8, 10)),
        party: normalizePartyName(rawParty, customerCode),
        rawParty,
        customerCode,
        brand: normalizeBrandName(String(map.brand ? r[map.brand] : '')),
        category: String(map.category ? r[map.category] : '').trim(),
        skuCode: String(map.skuCode ? r[map.skuCode] : '').trim(),
        skuName: String(map.skuName ? r[map.skuName] : '').trim(),
        packSize: String(map.packSize ? r[map.packSize] : '').trim(),
        invoiceNo: String(map.invoiceNo ? r[map.invoiceNo] : '').trim(),
        invoiceType: String(map.invoiceType ? r[map.invoiceType] : 'Sales').trim() || 'Sales',
        qty: round2(qty),
        bonusQty: round2(bonusQty),
        nsi: round2(nsi),
        tp: round2(tp),
      });
    }
  }

  const undelSheetName = findSheet(wb, ['Undelivered Till Date', 'Undelivered']);
  if (undelSheetName) {
    const { headers, rows } = getSheetData(wb.Sheets[undelSheetName]);
    const { map, diagnostic } = buildColumnResolver(headers, UNDELIVERED_ALIASES, 'Data_Source_Updated.xlsx', undelSheetName, rows.length);
    diagnostics.push(diagnostic);

    for (const r of rows) {
      const isoDate = map.invoiceDate ? parseFlexibleDate(r[map.invoiceDate]) : null;
      if (!isoDate) continue;
      const rawParty = String(map.customerName ? r[map.customerName] : '').trim();
      const customerCode = String(map.customerCode ? r[map.customerCode] : '').trim();
      const undeliveredQty = map.undeliveredQty ? parseNumber(r[map.undeliveredQty]) : 0;
      const undeliveredBonusQty = map.undeliveredBonusQty ? parseNumber(r[map.undeliveredBonusQty]) : 0;
      const undeliveredNsi = map.undeliveredNsi ? parseNumber(r[map.undeliveredNsi]) : 0;
      const undeliveredNet = map.undeliveredNet ? parseNumber(r[map.undeliveredNet]) : undeliveredNsi;
      const undeliveredTp = map.undeliveredTp ? parseNumber(r[map.undeliveredTp]) : undeliveredNet;
      if (undeliveredQty === 0 && undeliveredBonusQty === 0 && undeliveredNsi === 0 && undeliveredNet === 0 && undeliveredTp === 0) continue;

      undelivered.push({
        date: isoDate,
        yearMonth: isoDate.slice(0, 7),
        day: Number(isoDate.slice(8, 10)),
        party: normalizePartyName(rawParty, customerCode),
        rawParty,
        customerCode,
        brand: normalizeBrandName(String(map.brand ? r[map.brand] : '')),
        skuCode: String(map.skuCode ? r[map.skuCode] : '').trim(),
        skuName: String(map.skuName ? r[map.skuName] : '').trim(),
        packSize: String(map.packSize ? r[map.packSize] : '').trim(),
        invoiceNo: String(map.invoiceNo ? r[map.invoiceNo] : '').trim(),
        undeliveredQty: round2(undeliveredQty),
        undeliveredBonusQty: round2(undeliveredBonusQty),
        undeliveredNsi: round2(undeliveredNsi),
        undeliveredNet: round2(undeliveredNet),
        undeliveredTp: round2(undeliveredTp),
      });
    }
  }

  let asOfDate = '';
  for (const s of sales) if (s.date > asOfDate) asOfDate = s.date;
  for (const u of undelivered) if (u.date > asOfDate) asOfDate = u.date;

  const snapshot = {
    generatedAt: new Date().toISOString(),
    asOfDate: asOfDate || new Date().toISOString().slice(0, 10),
    month: (asOfDate || new Date().toISOString()).slice(0, 7),
    sourceFile: 'Data_Source_Updated.xlsx',
    salesCount: sales.length,
    undeliveredCount: undelivered.length,
    undeliveredTpTotal: round2(undelivered.reduce((total, row) => total + row.undeliveredTp, 0)),
    diagnostics,
    sales,
    undelivered,
  };

  fs.writeFileSync(path.join(DATA_DIR, 'mtd-snapshot.json'), JSON.stringify(snapshot));
  console.log(`  -> mtd-snapshot.json: ${sales.length} sales rows, ${undelivered.length} undelivered rows, asOf=${snapshot.asOfDate}`);
  return snapshot;
}

function processHistory() {
  console.log("Scanning Sales Data_July'2025 to Dec'2026...");
  const files = walkXlsxFiles(HISTORY_ROOT);
  const monthBuckets = new Map();
  const diagnostics = [];
  const partySet = new Set();
  const brandSet = new Set();
  const skuMap = new Map();

  for (const filePath of files) {
    const baseName = path.basename(filePath);
    const fileYearMonth = inferYearMonthFromFileName(baseName);
    const wb = readWorkbookSafe(filePath);
    const sheetName =
      findSheet(wb, ['Primary Sales Details', 'Master', 'Sales Details', 'Sales']) ?? wb.SheetNames[0];
    const { headers, rows } = getSheetData(wb.Sheets[sheetName]);
    const { map, diagnostic } = buildColumnResolver(headers, SALES_ALIASES, baseName, sheetName, rows.length);
    diagnostics.push(diagnostic);

    for (const r of rows) {
      const isoDate = map.date ? parseFlexibleDate(r[map.date]) : null;
      let yearMonth = map.yearMonth ? normalizeMonthString(r[map.yearMonth]) : null;
      if ((!yearMonth || yearMonth === 'ALL') && isoDate) yearMonth = isoDate.slice(0, 7);
      if ((!yearMonth || yearMonth === 'ALL') && fileYearMonth) yearMonth = fileYearMonth;
      if (!yearMonth || !/^\d{4}-\d{2}$/.test(yearMonth)) continue;

      const day = isoDate ? Number(isoDate.slice(8, 10)) : 1;
      const rawParty = String(
        (map.standardizedAccount && r[map.standardizedAccount]) ||
          (map.customerName && r[map.customerName]) ||
          ''
      ).trim();
      const customerCode = String(map.customerCode ? r[map.customerCode] : '').trim();
      const party = normalizePartyName(rawParty, customerCode);
      const brand = normalizeBrandName(String(map.brand ? r[map.brand] : ''));
      const skuCode = String(map.skuCode ? r[map.skuCode] : '').trim() || 'UNKNOWN';
      const skuName = String(map.skuName ? r[map.skuName] : '').trim() || skuCode;
      const invType = String(map.invoiceType ? r[map.invoiceType] : 'Sales').trim();
      const qty = map.qty ? parseNumber(r[map.qty]) : 0;
      const bonusQty = map.bonusQty ? parseNumber(r[map.bonusQty]) : 0;
      const nsi = map.nsi ? parseNumber(r[map.nsi]) : 0;
      const tp = map.tp ? parseNumber(r[map.tp]) : nsi;

      if (!monthBuckets.has(yearMonth)) {
        monthBuckets.set(yearMonth, {
          yearMonth,
          fyLabel: getFyLabel(yearMonth),
          totalQty: 0,
          totalBonusQty: 0,
          totalNsi: 0,
          totalTp: 0,
          salesOnlyNsi: 0,
          creditNoteNsi: 0,
          dailyMap: new Map(),
          byParty: {},
          byBrand: {},
          bySku: {},
        });
      }

      const b = monthBuckets.get(yearMonth);
      b.totalQty += qty;
      b.totalBonusQty += bonusQty;
      b.totalNsi += nsi;
      b.totalTp += tp;
      if (invType.toLowerCase().includes('credit') || nsi < 0) b.creditNoteNsi += nsi;
      else b.salesOnlyNsi += nsi;

      if (!b.dailyMap.has(day)) b.dailyMap.set(day, { dailyNsi: 0, dailyQty: 0 });
      const dm = b.dailyMap.get(day);
      dm.dailyNsi += nsi;
      dm.dailyQty += qty;

      if (!b.byParty[party]) b.byParty[party] = { qty: 0, nsi: 0, tp: 0 };
      b.byParty[party].qty += qty;
      b.byParty[party].nsi += nsi;
      b.byParty[party].tp += tp;

      if (!b.byBrand[brand]) b.byBrand[brand] = { qty: 0, nsi: 0, tp: 0 };
      b.byBrand[brand].qty += qty;
      b.byBrand[brand].nsi += nsi;
      b.byBrand[brand].tp += tp;

      if (!b.bySku[skuCode]) b.bySku[skuCode] = { name: skuName, brand, qty: 0, nsi: 0, tp: 0 };
      b.bySku[skuCode].qty += qty;
      b.bySku[skuCode].nsi += nsi;
      b.bySku[skuCode].tp += tp;

      partySet.add(party);
      brandSet.add(brand);
      if (!skuMap.has(skuCode)) skuMap.set(skuCode, { code: skuCode, name: skuName, brand });
    }
    console.log(`  parsed ${baseName} (${sheetName}: ${rows.length} rows)`);
  }

  const months = [...monthBuckets.values()]
    .sort((a, b) => a.yearMonth.localeCompare(b.yearMonth))
    .map((b) => {
      const sortedDays = [...b.dailyMap.entries()].sort((a, c) => a[0] - c[0]);
      let cumNsi = 0;
      const dailyCumulative = sortedDays.map(([day, val]) => {
        cumNsi += val.dailyNsi;
        return {
          day,
          dailyNsi: round2(val.dailyNsi),
          cumNsi: round2(cumNsi),
          dailyQty: round2(val.dailyQty),
        };
      });

      const roundMap = (m) => {
        const res = {};
        for (const [k, v] of Object.entries(m)) {
          res[k] = { ...v, qty: round2(v.qty), nsi: round2(v.nsi), tp: round2(v.tp) };
        }
        return res;
      };

      return {
        yearMonth: b.yearMonth,
        fyLabel: b.fyLabel,
        totalQty: round2(b.totalQty),
        totalBonusQty: round2(b.totalBonusQty),
        totalNsi: round2(b.totalNsi),
        totalTp: round2(b.totalTp),
        salesOnlyNsi: round2(b.salesOnlyNsi),
        creditNoteNsi: round2(b.creditNoteNsi),
        activeParties: Object.keys(b.byParty).length,
        activeSkus: Object.keys(b.bySku).length,
        dailyCumulative,
        byParty: roundMap(b.byParty),
        byBrand: roundMap(b.byBrand),
        bySku: roundMap(b.bySku),
      };
    });

  const snapshot = {
    generatedAt: new Date().toISOString(),
    monthCount: months.length,
    startMonth: months[0]?.yearMonth ?? '',
    endMonth: months[months.length - 1]?.yearMonth ?? '',
    sourceFiles: files.map((f) => path.basename(f)),
    diagnostics,
    months,
    partyDirectory: [...partySet].sort(),
    brandDirectory: [...brandSet].sort(),
    skuDirectory: [...skuMap.values()].sort((a, b) => a.name.localeCompare(b.name)),
  };

  fs.writeFileSync(path.join(DATA_DIR, 'history-snapshot.json'), JSON.stringify(snapshot));
  console.log(`  -> history-snapshot.json: ${months.length} months (${snapshot.startMonth} to ${snapshot.endMonth})`);
  return snapshot;
}

function processTargets(mtdSnapshot) {
  const wb = readWorkbookSafe(DATA_SOURCE_PATH);
  const targetsSheet = findSheet(wb, ['Targets', 'Target']);
  const note = targetsSheet
    ? 'Loaded from Data_Source_Updated.xlsx ("Targets" sheet).'
    : 'Legacy "Targets" sheet not present; PREVIEW monthly target uses "Account Wise Tgt Vs Ach".';

  const targets = [];
  if (targetsSheet) {
    const { headers, rows } = getSheetData(wb.Sheets[targetsSheet]);
    const { map } = buildColumnResolver(
      headers,
      TARGET_ALIASES,
      'Data_Source_Updated.xlsx',
      targetsSheet,
      rows.length
    );

    for (const r of rows) {
      const month = normalizeMonthString(map.month ? r[map.month] : 'ALL');
      const rawParty = String(map.partyName ? r[map.partyName] : 'ALL').trim();
      const partyName = !rawParty || rawParty.toUpperCase() === 'ALL' ? 'ALL' : normalizePartyName(rawParty);
      const rawBrand = String(map.brand ? r[map.brand] : 'ALL').trim();
      const brand = !rawBrand || rawBrand.toUpperCase() === 'ALL' ? 'ALL' : normalizeBrandName(rawBrand);
      const rawSku = String(map.sku ? r[map.sku] : 'ALL').trim();
      const sku = !rawSku || rawSku.toUpperCase() === 'ALL' ? 'ALL' : rawSku;
      const targetQty = map.targetQty ? parseNumber(r[map.targetQty]) : 0;
      const targetNsi = map.targetNsi ? parseNumber(r[map.targetNsi]) : 0;
      const targetTp = map.targetTp ? parseNumber(r[map.targetTp]) : 0;
      if (targetQty === 0 && targetNsi === 0 && targetTp === 0) continue;
      targets.push({ month, partyName, brand, sku, targetQty, targetNsi, targetTp });
    }
  }

  const snapshot = {
    generatedAt: new Date().toISOString(),
    sourceFile: 'Data_Source_Updated.xlsx',
    sheetName: targetsSheet ?? 'Not present',
    isScaffoldedBaseline: false,
    note,
    targets,
    ...buildSetupViews(wb, mtdSnapshot),
  };

  fs.writeFileSync(path.join(DATA_DIR, 'targets-snapshot.json'), JSON.stringify(snapshot, null, 2));
  console.log(`  -> targets-snapshot.json: ${targets.length} legacy target rows (sheet="${targetsSheet ?? 'Not present'}")`);
  return snapshot;
}

fs.mkdirSync(DATA_DIR, { recursive: true });
const mtd = processMtd();
processHistory();
processTargets(mtd);
console.log('Done! All JSON snapshots generated in public/data/.');
