export function formatBdtCompact(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1e7) return `${sign}৳${(abs / 1e7).toFixed(2)} Cr`;
  if (abs >= 1e5) return `${sign}৳${(abs / 1e5).toFixed(2)} L`;
  if (abs >= 1e3) return `${sign}৳${(abs / 1e3).toFixed(1)} K`;
  return `${sign}৳${Math.round(abs).toLocaleString('en-IN')}`;
}

export function formatBdtFull(value: number): string {
  return `৳${Math.round(value).toLocaleString('en-IN')}`;
}

export function formatNumberCompact(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(1)}K`;
  return `${sign}${Math.round(abs).toLocaleString('en-IN')}`;
}

export function formatNumberFull(value: number): string {
  return Math.round(value).toLocaleString('en-IN');
}

export function formatPct(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${(value * 100).toFixed(digits)}%`;
}

export function formatSignedPct(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const pct = value * 100;
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(digits)}%`;
}

export function formatSignedPp(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const pp = value * 100;
  const sign = pp > 0 ? '+' : '';
  return `${sign}${pp.toFixed(digits)} pp`;
}

export function formatMonthLabel(yearMonth: string): string {
  if (!yearMonth || yearMonth.length < 7) return yearMonth;
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  const y = yearMonth.slice(0, 4);
  const m = Number(yearMonth.slice(5, 7));
  return `${months[m - 1] ?? m} ${y}`;
}

export function exportRowsToCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const esc = (v: string | number) => {
    const s = String(v ?? '');
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
