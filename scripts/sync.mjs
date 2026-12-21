import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = process.env.DASHBOARD_SRC || root;
const dryRun = process.argv.includes('--dry-run');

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
if (!mtd.salesCount || !read('history-snapshot.json').monthCount || !read('targets-snapshot.json').targets.length) {
  throw new Error('A snapshot came out empty. Nothing was published.');
}

if (dryRun) {
  console.log(`Dry run OK. Data as of ${mtd.asOfDate}; skipped git add/commit/push.`);
  process.exit(0);
}

run('git', ['add', 'public/data']);
try {
  run('git', ['diff', '--cached', '--quiet', '--', 'public/data']);
} catch {
  run('git', ['commit', '-m', `Data as of ${mtd.asOfDate}`, '--', 'public/data']);
}
run('git', ['push']);
console.log(`Pushed. Data as of ${mtd.asOfDate}; the phone link updates when the GitHub Action finishes.`);