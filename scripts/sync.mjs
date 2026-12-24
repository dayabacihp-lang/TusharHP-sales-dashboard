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

const need = ['Till Date.xlsx', 'Target_Setup.xlsx', "Sales Data_July'2025 to Nov'2026"];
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
if (
  !mtd.salesCount ||
  !Number.isFinite(mtd.undeliveredTpTotal) ||
  !read('history-snapshot.json').monthCount ||
  !Array.isArray(targets.targets) ||
  !Array.isArray(targets.accountWiseTargets) ||
  !Array.isArray(targets.brandWiseTargets) ||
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

if (dryRun) {
  console.log(`Dry run OK. Data as of ${today}; skipped git add/commit/push.`);
  process.exit(0);
}

run('git', ['add', 'public/data']);
try {
  run('git', ['diff', '--cached', '--quiet', '--', 'public/data']);
} catch {
  run('git', ['commit', '-m', `Data as of ${today}`, '--', 'public/data']);
}
run('git', ['push']);
console.log(`Pushed. Data as of ${today}; the Cloudflare link will update in 1-2 minutes.`);