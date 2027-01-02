import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = process.env.DASHBOARD_SRC || root;
const dryRun = process.argv.includes('--dry-run');

function getDhakaTodayIso() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const day = parts.find((part) => part.type === 'day')?.value;
  if (!year || !month || !day) {
    throw new Error("Could not determine today's date in Asia/Dhaka.");
  }
  return `${year}-${month}-${day}`;
}

const need = ['Data_Source_Updated.xlsx', "Sales Data_July'2025 to Dec'2026"];
const missing = need.filter((n) => !fs.existsSync(path.join(src, n)));
if (missing.length) throw new Error(`Missing in ${src}: ${missing.join(', ')}`);

const run = (cmd, args) =>
  execFileSync(cmd, args, {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, DASHBOARD_SRC: src },
  });

run(process.execPath, ['scripts/generate-snapshots.mjs']);

const read = (f) => JSON.parse(fs.readFileSync(path.join(root, 'public/data', f), 'utf8'));
const mtd = read('mtd-snapshot.json');
const targets = read('targets-snapshot.json');
const historyPath = path.join(root, 'public/data', 'daily-history.json');
if (
  !Array.isArray(mtd.sales) ||
  mtd.salesCount !== mtd.sales.length ||
  !Array.isArray(mtd.diagnostics) ||
  !mtd.diagnostics.some((diagnostic) => /sales/i.test(diagnostic.sheetName)) ||
  !Number.isFinite(mtd.undeliveredTpTotal) ||
  !read('history-snapshot.json').monthCount ||
  !Array.isArray(targets.targets) ||
  !Array.isArray(targets.accountWiseTargets) ||
  !Array.isArray(targets.brandWiseTargets) ||
  !targets.tusharPerformance ||
  !Array.isArray(targets.tusharPerformance.parties) ||
  !Array.isArray(targets.tusharPerformance.brandWiseTargets) ||
  !Array.isArray(targets.tusharPerformance.diagnostics?.unmatchedParties) ||
  !Array.isArray(targets.tusharPerformance.diagnostics?.noMtdActivityParties) ||
  !Array.isArray(targets.tusharPerformance.diagnostics?.missingBrandRows) ||
  !Array.isArray(targets.accountWiseCollection) ||
  !Array.isArray(targets.matchingDiagnostics)
) {
  throw new Error('A snapshot came out empty. Nothing was published.');
}
if (
  targets.accountWiseTargets.length === 0 ||
  targets.accountWiseTargets.some(
    (row) =>
      typeof row.partyName !== 'string' ||
      !row.partyName.trim() ||
      typeof row.targetBdt !== 'number' ||
      !Number.isFinite(row.targetBdt)
  )
) {
  throw new Error('Account Wise Tgt Vs Ach target rows are missing or invalid.');
}
const accountDiagnosticNames = new Set(
  targets.matchingDiagnostics
    .filter((row) => row.dimension === 'account')
    .map((row) => row.name)
);
if (targets.accountWiseTargets.some((row) => !accountDiagnosticNames.has(row.partyName))) {
  throw new Error('An Account Wise Tgt Vs Ach account is missing from matching/gap diagnostics.');
}
if (
  targets.tusharPerformance.assignedPartyCount !== targets.tusharPerformance.parties.length ||
  Object.values(targets.tusharPerformance.totals).some(
    (value) => typeof value !== 'number' || !Number.isFinite(value)
  ) ||
  targets.tusharPerformance.parties.some(
    (row) =>
      typeof row.partyName !== 'string' ||
      !row.partyName.trim() ||
      typeof row.targetBdt !== 'number' ||
      !Number.isFinite(row.targetBdt)
  ) ||
  targets.tusharPerformance.brandWiseTargets.some(
    (row) =>
      typeof row.brandName !== 'string' ||
      !row.brandName.trim() ||
      typeof row.targetBdt !== 'number' ||
      !Number.isFinite(row.targetBdt)
  )
) {
  throw new Error('Tushar performance targets or assignment diagnostics are invalid.');
}
const accountWiseTargetTotalBdt = targets.accountWiseTargets.reduce(
  (total, row) => total + Number(row.targetBdt),
  0
);
if (
  !Number.isFinite(targets.accountWiseTargetTotalBdt) ||
  Math.abs(accountWiseTargetTotalBdt - targets.accountWiseTargetTotalBdt) > 0.01
) {
  throw new Error('Account Wise Tgt Vs Ach targets are missing or the BDT total does not reconcile.');
}
const today = getDhakaTodayIso();

function sumRows(rows, nsiKey, tpKey, qtyKey) {
  return rows.reduce(
    (total, row) => ({
      nsi: total.nsi + Number(row[nsiKey] || 0),
      tp: total.tp + Number(row[tpKey] || 0),
      qty: total.qty + Number(row[qtyKey] || 0),
    }),
    { nsi: 0, tp: 0, qty: 0 }
  );
}

function sumRowsByDate(rows, dateKey, nsiKey, tpKey, qtyKey) {
  const totalsByDate = {};
  for (const row of rows) {
    const date = row[dateKey];
    if (!date) continue;
    const total = totalsByDate[date] ?? { nsi: 0, tp: 0, qty: 0 };
    total.nsi += Number(row[nsiKey] || 0);
    total.tp += Number(row[tpKey] || 0);
    total.qty += Number(row[qtyKey] || 0);
    totalsByDate[date] = total;
  }
  return totalsByDate;
}

function roundTotals(totals) {
  return {
    nsi: Math.round(totals.nsi * 100) / 100,
    tp: Math.round(totals.tp * 100) / 100,
    qty: Math.round(totals.qty * 100) / 100,
  };
}

const oldDailyHistory = fs.existsSync(historyPath)
  ? JSON.parse(fs.readFileSync(historyPath, 'utf8'))
  : { days: {} };
if (
  !oldDailyHistory ||
  typeof oldDailyHistory !== 'object' ||
  !oldDailyHistory.days ||
  typeof oldDailyHistory.days !== 'object' ||
  Array.isArray(oldDailyHistory.days)
) {
  throw new Error('daily-history.json is invalid; refusing to overwrite daily history.');
}

const days = oldDailyHistory.days;
const sales = sumRows(mtd.sales, 'nsi', 'tp', 'qty');
const undelivered = sumRows(mtd.undelivered, 'undeliveredNsi', 'undeliveredTp', 'undeliveredQty');
const salesDiagnostic = mtd.diagnostics.find((diagnostic) =>
  /sales/i.test(diagnostic.sheetName)
);
const undeliveredDiagnostic = mtd.diagnostics.find((diagnostic) =>
  /undelivered/i.test(diagnostic.sheetName)
);
const salesHasDate = Boolean(
  salesDiagnostic?.mapped.date
);
const undeliveredHasDate = Boolean(undeliveredDiagnostic?.mapped.invoiceDate);
const salesByDate = sumRowsByDate(mtd.sales, 'date', 'nsi', 'tp', 'qty');
const undeliveredByDate = sumRowsByDate(
  mtd.undelivered,
  'date',
  'undeliveredNsi',
  'undeliveredTp',
  'undeliveredQty'
);

if (salesHasDate) {
  for (const [date, totals] of Object.entries(salesByDate)) {
    days[date] = {
      ...days[date],
      salesDaily: roundTotals(totals),
    };
  }
}
if (undeliveredHasDate) {
  for (const [date, totals] of Object.entries(undeliveredByDate)) {
    days[date] = {
      ...days[date],
      undeliveredDaily: roundTotals(totals),
    };
  }
}

const previousSalesDate = Object.keys(days)
  .filter(
    (date) =>
      date < today &&
      date.slice(0, 7) === today.slice(0, 7) &&
      days[date]?.salesTillDate
  )
  .sort()
  .pop();
const previousSales = previousSalesDate ? days[previousSalesDate].salesTillDate : null;
const salesDaily = salesHasDate
  ? salesByDate[today] ?? { nsi: 0, tp: 0, qty: 0 }
  : {
      nsi: sales.nsi - Number(previousSales?.nsi || 0),
      tp: sales.tp - Number(previousSales?.tp || 0),
      qty: sales.qty - Number(previousSales?.qty || 0),
    };
days[today] = {
  ...days[today],
  salesTillDate: roundTotals(sales),
  undeliveredTillDate: roundTotals(undelivered),
  salesDaily: roundTotals(salesDaily),
  undeliveredDaily: undeliveredHasDate
    ? roundTotals(undeliveredByDate[today] ?? { nsi: 0, tp: 0, qty: 0 })
    : roundTotals(undelivered),
};
const dailyHistory = {
  generatedAt: new Date().toISOString(),
  timeZone: 'Asia/Dhaka',
  days,
};
fs.writeFileSync(historyPath, JSON.stringify(dailyHistory));
console.log(`  -> daily-history.json: ${Object.keys(days).length} dates, updated=${today}`);

if (dryRun) {
  console.log(`Dry run OK. Data as of ${today}; skipped git add/commit/push.`);
  process.exit(0);
}

run('git', ['add', 'public/data']);
try {
  run('git', ['diff', '--cached', '--quiet', '--', 'public/data']);
} catch {
  run('git', [
    'commit',
    '-m',
    `Data as of ${today}`,
    '-m',
    'Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>',
    '--',
    'public/data',
  ]);
}
run('git', ['push']);
console.log(`Pushed. Data as of ${today}; the Cloudflare link will update in 1-2 minutes.`);