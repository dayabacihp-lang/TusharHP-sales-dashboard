import type {
  CollaborationMetrics,
  DateContextMode,
  DimensionBreakdownRow,
  HistoryMonthBucket,
  SalesLineItem,
  TargetRow,
  TimePaceContext,
  UndeliveredLineItem,
} from '../types/data';

const DHAKA_TIMEZONE = 'Asia/Dhaka';

export function getDaysInMonth(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

export function getAsiaDhakaTodayIso(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: DHAKA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '12';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

/**
 * Computes Time-Elapsed % = daysElapsed / totalDaysInMonth using either
 * the uploaded file As-Of date or Asia/Dhaka today context.
 */
export function computeTimePace(
  fileAsOfDate: string,
  mode: DateContextMode = 'file_as_of'
): TimePaceContext {
  const dhakaToday = getAsiaDhakaTodayIso();
  const baseDate = mode === 'dhaka_today' ? dhakaToday : fileAsOfDate || dhakaToday;

  const year = Number(baseDate.slice(0, 4));
  const month = Number(baseDate.slice(5, 7));
  const rawDay = Number(baseDate.slice(8, 10));
  const totalDaysInMonth = getDaysInMonth(year, month);
  const daysElapsed = Math.max(1, Math.min(rawDay, totalDaysInMonth));
  const daysRemaining = Math.max(0, totalDaysInMonth - daysElapsed);

  return {
    asOfDate: `${year}-${String(month).padStart(2, '0')}-${String(daysElapsed).padStart(2, '0')}`,
    year,
    month,
    yearMonth: `${year}-${String(month).padStart(2, '0')}`,
    daysElapsed,
    totalDaysInMonth,
    daysRemaining,
    timeElapsedPct: daysElapsed / totalDaysInMonth,
    timeZone: DHAKA_TIMEZONE,
  };
}

function isWildcard(value: string): boolean {
  const v = value.trim().toUpperCase();
  return !v || v === 'ALL' || v === '*';
}

function matchesMonth(targetMonth: string, queryMonth: string): boolean {
  if (isWildcard(targetMonth)) return true;
  return targetMonth.trim() === queryMonth.trim();
}

function normalizeCmp(value: string): string {
  return value.trim().toLowerCase();
}

function sumTargetRows(rows: TargetRow[]): { qty: number; nsi: number; tp: number } {
  return rows.reduce(
    (acc, r) => ({
      qty: acc.qty + r.targetQty,
      nsi: acc.nsi + r.targetNsi,
      tp: acc.tp + r.targetTp,
    }),
    { qty: 0, nsi: 0, tp: 0 }
  );
}

export interface TargetResolution {
  targetQty: number;
  targetNsi: number;
  targetTp: number;
  source: CollaborationMetrics['targetSource'];
}

/**
 * Resolves targets supporting "ALL" wildcards at Party, Brand, or SKU level.
 * Uses strict precedence to avoid double-counting overlapping wildcard rows:
 *  1. Global view (Party=ALL, Brand=ALL, SKU=ALL):
 *     - Prefer explicit (ALL, ALL, ALL) row
 *     - Else sum distinct Party-level (Party, ALL, ALL) rows
 *     - Else sum distinct Brand-level (ALL, Brand, ALL) rows
 *     - Else sum specific SKU rows
 *  2. Filtered view:
 *     - Exact match (Party, Brand, SKU) -> most specific
 *     - Party + Brand wildcard (Party, Brand, ALL)
 *     - Party wildcard (Party, ALL, ALL) or sum of Party's Brand/SKU targets
 *     - Brand wildcard (ALL, Brand, ALL) or sum of Brand's Party/SKU targets
 *     - Global ALL fallback ONLY if no filtered targets exist
 */
export function resolveTarget(
  allTargets: TargetRow[],
  month: string,
  party = 'ALL',
  brand = 'ALL',
  sku = 'ALL'
): TargetResolution {
  const monthRows = allTargets.filter((t) => matchesMonth(t.month, month));
  // Prefer month-specific rows over month="ALL" rows when both exist
  const specificMonthRows = monthRows.filter((t) => !isWildcard(t.month));
  const pool = specificMonthRows.length > 0 ? specificMonthRows : monthRows;

  if (pool.length === 0) {
    return { targetQty: 0, targetNsi: 0, targetTp: 0, source: 'none' };
  }

  const pAll = isWildcard(party);
  const bAll = isWildcard(brand);
  const sAll = isWildcard(sku);
  const pNorm = normalizeCmp(party);
  const bNorm = normalizeCmp(brand);
  const sNorm = normalizeCmp(sku);

  const globalAllRows = pool.filter(
    (t) => isWildcard(t.partyName) && isWildcard(t.brand) && isWildcard(t.sku)
  );
  const partyOnlyRows = pool.filter(
    (t) => !isWildcard(t.partyName) && isWildcard(t.brand) && isWildcard(t.sku)
  );
  const brandOnlyRows = pool.filter(
    (t) => isWildcard(t.partyName) && !isWildcard(t.brand) && isWildcard(t.sku)
  );
  const skuSpecificRows = pool.filter((t) => !isWildcard(t.sku));

  // Case 1: Global Total
  if (pAll && bAll && sAll) {
    if (globalAllRows.length > 0) {
      const s = sumTargetRows(globalAllRows);
      return { targetQty: s.qty, targetNsi: s.nsi, targetTp: s.tp, source: 'global_all' };
    }
    if (partyOnlyRows.length > 0) {
      const s = sumTargetRows(partyOnlyRows);
      return { targetQty: s.qty, targetNsi: s.nsi, targetTp: s.tp, source: 'aggregated' };
    }
    if (brandOnlyRows.length > 0) {
      const s = sumTargetRows(brandOnlyRows);
      return { targetQty: s.qty, targetNsi: s.nsi, targetTp: s.tp, source: 'aggregated' };
    }
    const s = sumTargetRows(skuSpecificRows);
    return { targetQty: s.qty, targetNsi: s.nsi, targetTp: s.tp, source: s.nsi > 0 ? 'aggregated' : 'none' };
  }

  // Case 2: SKU selected
  if (!sAll) {
    const exactSku = pool.filter(
      (t) =>
        (pAll ? isWildcard(t.partyName) : normalizeCmp(t.partyName) === pNorm) &&
        (bAll ? isWildcard(t.brand) : normalizeCmp(t.brand) === bNorm) &&
        normalizeCmp(t.sku) === sNorm
    );
    if (exactSku.length > 0) {
      const s = sumTargetRows(exactSku);
      return { targetQty: s.qty, targetNsi: s.nsi, targetTp: s.tp, source: 'exact' };
    }
    const anyPartySku = pool.filter(
      (t) => isWildcard(t.partyName) && normalizeCmp(t.sku) === sNorm
    );
    if (pAll && anyPartySku.length > 0) {
      const s = sumTargetRows(anyPartySku);
      return { targetQty: s.qty, targetNsi: s.nsi, targetTp: s.tp, source: 'party_wildcard' };
    }
    if (pAll) {
      const sumPartySku = pool.filter((t) => normalizeCmp(t.sku) === sNorm);
      if (sumPartySku.length > 0) {
        const s = sumTargetRows(sumPartySku);
        return { targetQty: s.qty, targetNsi: s.nsi, targetTp: s.tp, source: 'aggregated' };
      }
    }
    return { targetQty: 0, targetNsi: 0, targetTp: 0, source: 'none' };
  }

  // Case 3: Party + Brand selected
  if (!pAll && !bAll) {
    const exactPB = pool.filter(
      (t) =>
        normalizeCmp(t.partyName) === pNorm &&
        normalizeCmp(t.brand) === bNorm &&
        isWildcard(t.sku)
    );
    if (exactPB.length > 0) {
      const s = sumTargetRows(exactPB);
      return { targetQty: s.qty, targetNsi: s.nsi, targetTp: s.tp, source: 'exact' };
    }
    const sumPBSku = pool.filter(
      (t) =>
        normalizeCmp(t.partyName) === pNorm &&
        normalizeCmp(t.brand) === bNorm &&
        !isWildcard(t.sku)
    );
    if (sumPBSku.length > 0) {
      const s = sumTargetRows(sumPBSku);
      return { targetQty: s.qty, targetNsi: s.nsi, targetTp: s.tp, source: 'aggregated' };
    }
    return { targetQty: 0, targetNsi: 0, targetTp: 0, source: 'none' };
  }

  // Case 4: Party only
  if (!pAll && bAll) {
    const exactParty = partyOnlyRows.filter((t) => normalizeCmp(t.partyName) === pNorm);
    if (exactParty.length > 0) {
      const s = sumTargetRows(exactParty);
      return { targetQty: s.qty, targetNsi: s.nsi, targetTp: s.tp, source: 'exact' };
    }
    const partyBrandRows = pool.filter(
      (t) => normalizeCmp(t.partyName) === pNorm && !isWildcard(t.brand) && isWildcard(t.sku)
    );
    if (partyBrandRows.length > 0) {
      const s = sumTargetRows(partyBrandRows);
      return { targetQty: s.qty, targetNsi: s.nsi, targetTp: s.tp, source: 'aggregated' };
    }
    const partySkuRows = pool.filter(
      (t) => normalizeCmp(t.partyName) === pNorm && !isWildcard(t.sku)
    );
    if (partySkuRows.length > 0) {
      const s = sumTargetRows(partySkuRows);
      return { targetQty: s.qty, targetNsi: s.nsi, targetTp: s.tp, source: 'aggregated' };
    }
    return { targetQty: 0, targetNsi: 0, targetTp: 0, source: 'none' };
  }

  // Case 5: Brand only
  if (pAll && !bAll) {
    const exactBrand = brandOnlyRows.filter((t) => normalizeCmp(t.brand) === bNorm);
    if (exactBrand.length > 0) {
      const s = sumTargetRows(exactBrand);
      return { targetQty: s.qty, targetNsi: s.nsi, targetTp: s.tp, source: 'party_wildcard' };
    }
    const partyBrandRows = pool.filter(
      (t) => !isWildcard(t.partyName) && normalizeCmp(t.brand) === bNorm && isWildcard(t.sku)
    );
    if (partyBrandRows.length > 0) {
      const s = sumTargetRows(partyBrandRows);
      return { targetQty: s.qty, targetNsi: s.nsi, targetTp: s.tp, source: 'aggregated' };
    }
    const brandSkuRows = pool.filter(
      (t) => normalizeCmp(t.brand) === bNorm && !isWildcard(t.sku)
    );
    if (brandSkuRows.length > 0) {
      const s = sumTargetRows(brandSkuRows);
      return { targetQty: s.qty, targetNsi: s.nsi, targetTp: s.tp, source: 'aggregated' };
    }
    return { targetQty: 0, targetNsi: 0, targetTp: 0, source: 'none' };
  }

  return { targetQty: 0, targetNsi: 0, targetTp: 0, source: 'none' };
}

/**
 * Core BI calculation engine for MTD Sales, Undelivered, Combined Collaboration,
 * Pace Variance, Projected EOM, and Required Daily Run Rate (Before & After Undelivered).
 */
export function computeCollaborationMetrics(
  salesRows: SalesLineItem[],
  undeliveredRows: UndeliveredLineItem[],
  target: TargetResolution,
  pace: TimePaceContext
): CollaborationMetrics {
  let salesQty = 0;
  let salesBonusQty = 0;
  let salesNsi = 0;
  let salesTp = 0;
  let creditNoteNsi = 0;

  for (const r of salesRows) {
    salesQty += r.qty;
    salesBonusQty += r.bonusQty;
    salesNsi += r.nsi;
    salesTp += r.tp;
    if (r.invoiceType.toLowerCase().includes('credit') || r.nsi < 0) {
      creditNoteNsi += r.nsi;
    }
  }

  let undeliveredQty = 0;
  let undeliveredBonusQty = 0;
  let undeliveredNsi = 0;
  let undeliveredNet = 0;

  for (const u of undeliveredRows) {
    undeliveredQty += u.undeliveredQty;
    undeliveredBonusQty += u.undeliveredBonusQty;
    undeliveredNsi += u.undeliveredNsi;
    undeliveredNet += u.undeliveredNet;
  }

  const totalExpectedQty = salesQty + undeliveredQty;
  const totalExpectedNsi = salesNsi + undeliveredNsi;
  const hasTargetNsi = target.targetNsi > 0;
  const hasTargetQty = target.targetQty > 0;

  const actualAchPct = hasTargetNsi ? salesNsi / target.targetNsi : null;
  const undeliveredPct = hasTargetNsi ? undeliveredNsi / target.targetNsi : null;
  const combinedAchPct = hasTargetNsi ? totalExpectedNsi / target.targetNsi : null;
  const qtyActualAchPct = hasTargetQty ? salesQty / target.targetQty : null;
  const qtyCombinedAchPct = hasTargetQty ? totalExpectedQty / target.targetQty : null;

  const paceVarianceActualPct =
    actualAchPct !== null ? actualAchPct - pace.timeElapsedPct : null;
  const paceVarianceCombinedPct =
    combinedAchPct !== null ? combinedAchPct - pace.timeElapsedPct : null;

  const currentDailyRunRate = salesNsi / pace.daysElapsed;
  const projectedEomActualNsi = currentDailyRunRate * pace.totalDaysInMonth;
  const projectedEomCombinedNsi =
    (totalExpectedNsi / pace.daysElapsed) * pace.totalDaysInMonth;
  const projectedEomAchPct = hasTargetNsi
    ? projectedEomCombinedNsi / target.targetNsi
    : null;

  const gapBeforeUndelivered = hasTargetNsi ? Math.max(0, target.targetNsi - salesNsi) : 0;
  const gapAfterUndelivered = hasTargetNsi
    ? Math.max(0, target.targetNsi - totalExpectedNsi)
    : 0;

  const rdrBeforeUndelivered =
    hasTargetNsi && pace.daysRemaining > 0
      ? gapBeforeUndelivered / pace.daysRemaining
      : hasTargetNsi
        ? gapBeforeUndelivered
        : null;
  const rdrAfterUndelivered =
    hasTargetNsi && pace.daysRemaining > 0
      ? gapAfterUndelivered / pace.daysRemaining
      : hasTargetNsi
        ? gapAfterUndelivered
        : null;

  let status: CollaborationMetrics['status'] = 'no_target';
  if (paceVarianceCombinedPct !== null) {
    if (paceVarianceCombinedPct >= 0) status = 'on_pace';
    else if (paceVarianceCombinedPct >= -0.1) status = 'watch';
    else status = 'behind';
  }

  return {
    salesQty,
    salesBonusQty,
    salesNsi,
    salesTp,
    creditNoteNsi,
    undeliveredQty,
    undeliveredBonusQty,
    undeliveredNsi,
    undeliveredNet,
    targetQty: target.targetQty,
    targetNsi: target.targetNsi,
    targetTp: target.targetTp,
    targetSource: target.source,
    totalExpectedQty,
    totalExpectedNsi,
    actualAchPct,
    undeliveredPct,
    combinedAchPct,
    qtyActualAchPct,
    qtyCombinedAchPct,
    timeElapsedPct: pace.timeElapsedPct,
    paceVarianceActualPct,
    paceVarianceCombinedPct,
    projectedEomActualNsi,
    projectedEomCombinedNsi,
    projectedEomAchPct,
    currentDailyRunRate,
    rdrBeforeUndelivered,
    rdrAfterUndelivered,
    gapBeforeUndelivered,
    gapAfterUndelivered,
    status,
  };
}

export function getPriorMonthBucket(
  historyMonths: HistoryMonthBucket[],
  currentMonth: string
): HistoryMonthBucket | null {
  const [yStr, mStr] = currentMonth.split('-');
  let y = Number(yStr);
  let m = Number(mStr) - 1;
  if (m === 0) {
    m = 12;
    y -= 1;
  }
  const priorKey = `${y}-${String(m).padStart(2, '0')}`;
  return historyMonths.find((hm) => hm.yearMonth === priorKey) ?? null;
}

export function getPriorMtdValue(
  bucket: HistoryMonthBucket | null,
  daysElapsed: number,
  party = 'ALL',
  brand = 'ALL',
  sku = 'ALL'
): { priorFullNsi: number | null; priorMtdProratedNsi: number | null } {
  if (!bucket) return { priorFullNsi: null, priorMtdProratedNsi: null };

  const daysInPrior = getDaysInMonth(
    Number(bucket.yearMonth.slice(0, 4)),
    Number(bucket.yearMonth.slice(5, 7))
  );
  const ratio = Math.min(1, daysElapsed / daysInPrior);

  // Global view uses exact daily cumulative curve from prior month!
  if (isWildcard(party) && isWildcard(brand) && isWildcard(sku)) {
    const clampedDay = Math.min(daysElapsed, daysInPrior);
    const matched = [...bucket.dailyCumulative]
      .filter((d) => d.day <= clampedDay)
      .pop();
    return {
      priorFullNsi: bucket.totalNsi,
      priorMtdProratedNsi: matched ? matched.cumNsi : bucket.totalNsi * ratio,
    };
  }

  if (!isWildcard(sku)) {
    const entry = bucket.bySku[sku];
    if (!entry) return { priorFullNsi: 0, priorMtdProratedNsi: 0 };
    return { priorFullNsi: entry.nsi, priorMtdProratedNsi: entry.nsi * ratio };
  }

  if (!isWildcard(party)) {
    const entry = bucket.byParty[party];
    if (!entry) return { priorFullNsi: 0, priorMtdProratedNsi: 0 };
    return { priorFullNsi: entry.nsi, priorMtdProratedNsi: entry.nsi * ratio };
  }

  if (!isWildcard(brand)) {
    const entry = bucket.byBrand[brand];
    if (!entry) return { priorFullNsi: 0, priorMtdProratedNsi: 0 };
    return { priorFullNsi: entry.nsi, priorMtdProratedNsi: entry.nsi * ratio };
  }

  return { priorFullNsi: null, priorMtdProratedNsi: null };
}

export function buildDimensionBreakdown(
  dimension: 'party' | 'brand' | 'sku',
  salesRows: SalesLineItem[],
  undeliveredRows: UndeliveredLineItem[],
  targets: TargetRow[],
  pace: TimePaceContext,
  priorMonth: HistoryMonthBucket | null,
  activePartyFilter: string,
  activeBrandFilter: string
): DimensionBreakdownRow[] {
  const salesGroups = new Map<string, SalesLineItem[]>();
  const undelGroups = new Map<string, UndeliveredLineItem[]>();
  const labels = new Map<string, { label: string; sublabel?: string; brand?: string }>();

  const getKey = (item: { party: string; brand: string; skuCode: string; skuName: string }) => {
    if (dimension === 'party') return item.party;
    if (dimension === 'brand') return item.brand;
    return item.skuCode || item.skuName;
  };

  for (const s of salesRows) {
    const k = getKey(s);
    if (!k) continue;
    if (!salesGroups.has(k)) salesGroups.set(k, []);
    salesGroups.get(k)!.push(s);
    if (!labels.has(k)) {
      labels.set(k, {
        label: dimension === 'sku' ? s.skuName || s.skuCode : k,
        sublabel: dimension === 'sku' ? `${s.skuCode} · ${s.packSize || ''}`.trim() : undefined,
        brand: dimension === 'sku' ? s.brand : undefined,
      });
    }
  }

  for (const u of undeliveredRows) {
    const k = getKey(u);
    if (!k) continue;
    if (!undelGroups.has(k)) undelGroups.set(k, []);
    undelGroups.get(k)!.push(u);
    if (!labels.has(k)) {
      labels.set(k, {
        label: dimension === 'sku' ? u.skuName || u.skuCode : k,
        sublabel: dimension === 'sku' ? `${u.skuCode} · ${u.packSize || ''}`.trim() : undefined,
        brand: dimension === 'sku' ? u.brand : undefined,
      });
    }
  }

  // Also include target-only keys so 0-sale parties with targets stay visible!
  for (const t of targets) {
    if (!matchesMonth(t.month, pace.yearMonth)) continue;
    if (dimension === 'party' && !isWildcard(t.partyName)) {
      if (!labels.has(t.partyName)) labels.set(t.partyName, { label: t.partyName });
    } else if (dimension === 'brand' && !isWildcard(t.brand)) {
      if (!labels.has(t.brand)) labels.set(t.brand, { label: t.brand });
    } else if (dimension === 'sku' && !isWildcard(t.sku)) {
      if (!labels.has(t.sku)) labels.set(t.sku, { label: t.sku, sublabel: t.sku });
    }
  }

  const totalSalesAll = salesRows.reduce((s, r) => s + r.nsi, 0);
  const totalCombinedAll =
    totalSalesAll + undeliveredRows.reduce((s, u) => s + u.undeliveredNsi, 0);

  const daysInPrior = priorMonth
    ? getDaysInMonth(
        Number(priorMonth.yearMonth.slice(0, 4)),
        Number(priorMonth.yearMonth.slice(5, 7))
      )
    : 30;
  const prorateFactor = Math.min(1, pace.daysElapsed / daysInPrior);

  const out: DimensionBreakdownRow[] = [];
  for (const key of labels.keys()) {
    const sGroup = salesGroups.get(key) ?? [];
    const uGroup = undelGroups.get(key) ?? [];
    const tgt =
      dimension === 'party'
        ? resolveTarget(targets, pace.yearMonth, key, activeBrandFilter, 'ALL')
        : dimension === 'brand'
          ? resolveTarget(targets, pace.yearMonth, activePartyFilter, key, 'ALL')
          : resolveTarget(targets, pace.yearMonth, activePartyFilter, activeBrandFilter, key);

    const metrics = computeCollaborationMetrics(sGroup, uGroup, tgt, pace);
    const meta = labels.get(key)!;

    let priorMonthNsi: number | null = null;
    if (priorMonth) {
      if (dimension === 'party') priorMonthNsi = priorMonth.byParty[key]?.nsi ?? 0;
      else if (dimension === 'brand') priorMonthNsi = priorMonth.byBrand[key]?.nsi ?? 0;
      else priorMonthNsi = priorMonth.bySku[key]?.nsi ?? 0;
    }
    const priorMtdProratedNsi =
      priorMonthNsi !== null ? priorMonthNsi * prorateFactor : null;
    const momVsPriorMtdPct =
      priorMtdProratedNsi !== null && priorMtdProratedNsi > 0
        ? (metrics.salesNsi - priorMtdProratedNsi) / priorMtdProratedNsi
        : null;

    out.push({
      ...metrics,
      key,
      label: meta.label,
      sublabel: meta.sublabel,
      brand: meta.brand,
      priorMonthNsi,
      priorMtdProratedNsi,
      momVsPriorMtdPct,
      shareOfSalesPct: totalSalesAll > 0 ? metrics.salesNsi / totalSalesAll : 0,
      shareOfCombinedPct:
        totalCombinedAll > 0 ? metrics.totalExpectedNsi / totalCombinedAll : 0,
    });
  }

  return out.sort((a, b) => b.totalExpectedNsi - a.totalExpectedNsi);
}

/**
 * Computes daily cumulative sales vs target linear pace line and prior month cumulative line.
 */
export function buildDailyPaceCurve(
  salesRows: SalesLineItem[],
  undeliveredNsiTotal: number,
  targetNsi: number,
  pace: TimePaceContext,
  priorMonth: HistoryMonthBucket | null,
  isGlobalView: boolean
): Array<{
  day: number;
  label: string;
  actualCumNsi: number | null;
  combinedPointNsi: number | null;
  targetPaceNsi: number;
  priorCumNsi: number | null;
}> {
  const dailyMap = new Map<number, number>();
  for (const r of salesRows) {
    dailyMap.set(r.day, (dailyMap.get(r.day) ?? 0) + r.nsi);
  }

  const priorDailyMap = new Map<number, number>();
  if (priorMonth && isGlobalView) {
    for (const d of priorMonth.dailyCumulative) {
      priorDailyMap.set(d.day, d.cumNsi);
    }
  }

  const series = [];
  let cum = 0;
  let lastPriorCum = 0;

  for (let day = 1; day <= pace.totalDaysInMonth; day++) {
    const isPastOrToday = day <= pace.daysElapsed;
    if (isPastOrToday) {
      cum += dailyMap.get(day) ?? 0;
    }

    let priorCumNsi: number | null = null;
    if (priorMonth && isGlobalView) {
      const pVal = priorDailyMap.get(day);
      if (pVal !== undefined) lastPriorCum = pVal;
      priorCumNsi = lastPriorCum;
    }

    series.push({
      day,
      label: `D${day}`,
      actualCumNsi: isPastOrToday ? Math.round(cum) : null,
      combinedPointNsi:
        day === pace.daysElapsed ? Math.round(cum + undeliveredNsiTotal) : null,
      targetPaceNsi: Math.round((targetNsi / pace.totalDaysInMonth) * day),
      priorCumNsi: priorCumNsi !== null ? Math.round(priorCumNsi) : null,
    });
  }

  return series;
}

export interface MonthlyTrendPoint {
  yearMonth: string;
  shortLabel: string;
  fyLabel: string;
  nsi: number;
  qty: number;
  tp: number;
  momGrowthPct: number | null;
  isCurrentMtd?: boolean;
  undeliveredNsi?: number;
  projectedEomNsi?: number;
}

export function buildHistoricalTrend(
  historyMonths: HistoryMonthBucket[],
  party = 'ALL',
  brand = 'ALL',
  sku = 'ALL',
  currentMtd?: {
    yearMonth: string;
    salesNsi: number;
    salesQty: number;
    salesTp: number;
    undeliveredNsi: number;
    projectedEomCombinedNsi: number;
  }
): MonthlyTrendPoint[] {
  const sorted = [...historyMonths].sort((a, b) =>
    a.yearMonth.localeCompare(b.yearMonth)
  );
  const monthNames = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];

  const getLabel = (ym: string) => {
    const y = ym.slice(2, 4);
    const m = Number(ym.slice(5, 7));
    return `${monthNames[m - 1]} '${y}`;
  };

  const points: MonthlyTrendPoint[] = [];
  for (const hm of sorted) {
    let nsi = hm.totalNsi;
    let qty = hm.totalQty;
    let tp = hm.totalTp;

    if (!isWildcard(sku)) {
      const e = hm.bySku[sku];
      nsi = e?.nsi ?? 0;
      qty = e?.qty ?? 0;
      tp = e?.tp ?? 0;
    } else if (!isWildcard(party)) {
      const e = hm.byParty[party];
      nsi = e?.nsi ?? 0;
      qty = e?.qty ?? 0;
      tp = e?.tp ?? 0;
    } else if (!isWildcard(brand)) {
      const e = hm.byBrand[brand];
      nsi = e?.nsi ?? 0;
      qty = e?.qty ?? 0;
      tp = e?.tp ?? 0;
    }

    const prev = points[points.length - 1];
    const momGrowthPct =
      prev && prev.nsi > 0 ? (nsi - prev.nsi) / prev.nsi : null;

    points.push({
      yearMonth: hm.yearMonth,
      shortLabel: getLabel(hm.yearMonth),
      fyLabel: hm.fyLabel,
      nsi,
      qty,
      tp,
      momGrowthPct,
    });
  }

  if (currentMtd && !points.some((p) => p.yearMonth === currentMtd.yearMonth)) {
    const prev = points[points.length - 1];
    const momGrowthPct =
      prev && prev.nsi > 0
        ? (currentMtd.projectedEomCombinedNsi - prev.nsi) / prev.nsi
        : null;
    const y = Number(currentMtd.yearMonth.slice(0, 4));
    const m = Number(currentMtd.yearMonth.slice(5, 7));
    const fyLabel = m >= 7 ? `FY ${y}-${String(y + 1).slice(2)}` : `FY ${y - 1}-${String(y).slice(2)}`;

    points.push({
      yearMonth: currentMtd.yearMonth,
      shortLabel: `${getLabel(currentMtd.yearMonth)}*`,
      fyLabel,
      nsi: currentMtd.salesNsi,
      qty: currentMtd.salesQty,
      tp: currentMtd.salesTp,
      momGrowthPct,
      isCurrentMtd: true,
      undeliveredNsi: currentMtd.undeliveredNsi,
      projectedEomNsi: currentMtd.projectedEomCombinedNsi,
    });
  }

  return points;
}

export function computeYtdSummary(
  trend: MonthlyTrendPoint[],
  mode: 'FY' | 'CY' = 'FY'
): { label: string; ytdNsi: number; ytdQty: number; monthsCount: number; avgMonthlyNsi: number; bestMonth: MonthlyTrendPoint | null } {
  const closedMonths = trend.filter((p) => !p.isCurrentMtd);
  if (closedMonths.length === 0) {
    return { label: mode === 'FY' ? 'FY YTD' : 'CY YTD', ytdNsi: 0, ytdQty: 0, monthsCount: 0, avgMonthlyNsi: 0, bestMonth: null };
  }

  const latest = closedMonths[closedMonths.length - 1];
  let subset: MonthlyTrendPoint[];
  let label: string;

  if (mode === 'FY') {
    label = latest.fyLabel;
    subset = closedMonths.filter((p) => p.fyLabel === latest.fyLabel);
  } else {
    const cy = latest.yearMonth.slice(0, 4);
    label = `CY ${cy}`;
    subset = closedMonths.filter((p) => p.yearMonth.startsWith(cy));
  }

  const ytdNsi = subset.reduce((s, p) => s + p.nsi, 0);
  const ytdQty = subset.reduce((s, p) => s + p.qty, 0);
  const bestMonth = subset.reduce<MonthlyTrendPoint | null>(
    (best, cur) => (!best || cur.nsi > best.nsi ? cur : best),
    null
  );

  return {
    label,
    ytdNsi,
    ytdQty,
    monthsCount: subset.length,
    avgMonthlyNsi: subset.length > 0 ? ytdNsi / subset.length : 0,
    bestMonth,
  };
}
