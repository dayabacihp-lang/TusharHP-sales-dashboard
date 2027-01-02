import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Building2,
  CalendarDays,
  ChevronDown,
  SlidersHorizontal,
  History,
  LayoutDashboard,
  RotateCcw,
  Search,
  Tag,
  Upload,
  UserRound,
} from 'lucide-react';
import type {
  DimensionBreakdownRow,
  DailyHistorySnapshot,
  HistorySnapshot,
  MtdSnapshot,
  TargetRow,
  TargetsSnapshot,
  TimePaceContext,
} from './types/data';
import {
  buildDimensionBreakdown,
  buildHistoricalTrend,
  computeCollaborationMetrics,
  computeTimePace,
  getAsiaDhakaTodayIso,
  getPriorMonthBucket,
  getPriorMtdValue,
  resolveTarget,
} from './lib/metrics';
import { normalizePartyName } from './lib/columnMapper';
import { formatPct } from './lib/formatters';
import { OverviewTab } from './components/OverviewTab';
import { TusharBrandWiseDropdown } from './components/TusharBrandWiseDropdown';
import { PartiesTab } from './components/PartiesTab';
import { BrandsSkusTab } from './components/BrandsSkusTab';
import { HistoryTab } from './components/HistoryTab';
import { UploadModal } from './components/UploadModal';

type TabKey = 'overview' | 'tushar' | 'parties' | 'brands' | 'history';

const TABS: Array<{ key: TabKey; label: string; icon: React.ReactNode }> = [
  { key: 'overview', label: 'PREVIEW', icon: <LayoutDashboard className="h-4 w-4" /> },
  { key: 'tushar', label: 'Tushar', icon: <UserRound className="h-4 w-4" /> },
  { key: 'parties', label: 'Key Accounts', icon: <Building2 className="h-4 w-4" /> },
  { key: 'brands', label: 'Brands & SKUs', icon: <Tag className="h-4 w-4" /> },
  { key: 'history', label: 'Historical (YTD & MoM)', icon: <History className="h-4 w-4" /> },
];

function applySheetDimensionValues(
  row: DimensionBreakdownRow,
  source: {
    key: string;
    label: string;
    targetBdt: number;
    salesBdt: number;
    undeliveredBdt: number;
  },
  pace: TimePaceContext
): DimensionBreakdownRow {
  const totalExpectedNsi = source.salesBdt + source.undeliveredBdt;
  const hasTarget = source.targetBdt > 0;
  const actualAchPct = hasTarget ? source.salesBdt / source.targetBdt : null;
  const undeliveredPct = hasTarget ? source.undeliveredBdt / source.targetBdt : null;
  const combinedAchPct = hasTarget ? totalExpectedNsi / source.targetBdt : null;
  const paceVarianceActualPct =
    actualAchPct === null ? null : actualAchPct - pace.timeElapsedPct;
  const paceVarianceCombinedPct =
    combinedAchPct === null ? null : combinedAchPct - pace.timeElapsedPct;
  const gapBeforeUndelivered = hasTarget
    ? Math.max(0, source.targetBdt - source.salesBdt)
    : 0;
  const gapAfterUndelivered = hasTarget
    ? Math.max(0, source.targetBdt - totalExpectedNsi)
    : 0;
  const currentDailyRunRate = source.salesBdt / pace.daysElapsed;
  const projectedEomActualNsi = currentDailyRunRate * pace.totalDaysInMonth;
  const projectedEomCombinedNsi = (totalExpectedNsi / pace.daysElapsed) * pace.totalDaysInMonth;
  const rdrBeforeUndelivered = hasTarget
    ? pace.daysRemaining > 0
      ? gapBeforeUndelivered / pace.daysRemaining
      : gapBeforeUndelivered
    : null;
  const rdrAfterUndelivered = hasTarget
    ? pace.daysRemaining > 0
      ? gapAfterUndelivered / pace.daysRemaining
      : gapAfterUndelivered
    : null;
  let status: DimensionBreakdownRow['status'] = 'no_target';
  if (paceVarianceCombinedPct !== null) {
    if (paceVarianceCombinedPct >= 0) status = 'on_pace';
    else if (paceVarianceCombinedPct >= -0.1) status = 'watch';
    else status = 'behind';
  }

  return {
    ...row,
    key: source.key,
    label: source.label,
    salesNsi: source.salesBdt,
    undeliveredNsi: source.undeliveredBdt,
    targetNsi: source.targetBdt,
    targetSource: 'exact',
    totalExpectedNsi,
    actualAchPct,
    undeliveredPct,
    combinedAchPct,
    paceVarianceActualPct,
    paceVarianceCombinedPct,
    projectedEomActualNsi,
    projectedEomCombinedNsi,
    projectedEomAchPct: hasTarget ? projectedEomCombinedNsi / source.targetBdt : null,
    currentDailyRunRate,
    gapBeforeUndelivered,
    gapAfterUndelivered,
    rdrBeforeUndelivered,
    rdrAfterUndelivered,
    status,
    momVsPriorMtdPct:
      row.priorMtdProratedNsi !== null && row.priorMtdProratedNsi > 0
        ? (source.salesBdt - row.priorMtdProratedNsi) / row.priorMtdProratedNsi
        : null,
  };
}

function setSheetDimensionShares(rows: DimensionBreakdownRow[]): DimensionBreakdownRow[] {
  const totalSales = rows.reduce((total, row) => total + row.salesNsi, 0);
  const totalCombined = rows.reduce((total, row) => total + row.totalExpectedNsi, 0);
  return rows
    .map((row) => ({
      ...row,
      shareOfSalesPct: totalSales > 0 ? row.salesNsi / totalSales : 0,
      shareOfCombinedPct: totalCombined > 0 ? row.totalExpectedNsi / totalCombined : 0,
    }))
    .sort((a, b) => b.totalExpectedNsi - a.totalExpectedNsi);
}

export default function App() {
  const [mtd, setMtd] = useState<MtdSnapshot | null>(null);
  const [history, setHistory] = useState<HistorySnapshot | null>(null);
  const [dailyHistory, setDailyHistory] = useState<DailyHistorySnapshot | null>(null);
  const [targets, setTargets] = useState<TargetsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [tab, setTab] = useState<TabKey>('overview');
  const [dhakaToday, setDhakaToday] = useState(getAsiaDhakaTodayIso);
  const [partyFilter, setPartyFilter] = useState('ALL');
  const [brandFilter, setBrandFilter] = useState('ALL');
  const [skuFilter, setSkuFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setDhakaToday(getAsiaDhakaTodayIso()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    async function loadSnapshots() {
      try {
        const [mtdRes, histRes, dailyHistRes, tgtRes] = await Promise.all([
          fetch('/data/mtd-snapshot.json'),
          fetch('/data/history-snapshot.json'),
          fetch('/data/daily-history.json'),
          fetch('/data/targets-snapshot.json', { cache: 'no-cache' }),
        ]);
        if (!mtdRes.ok || !histRes.ok || !dailyHistRes.ok || !tgtRes.ok) {
          throw new Error(
            'Initial JSON snapshots could not be loaded from public/data/. Run `npm run sync`.'
          );
        }
        const [mtdJson, histJson, dailyHistJson, tgtJson] = (await Promise.all([
          mtdRes.json(),
          histRes.json(),
          dailyHistRes.json(),
          tgtRes.json(),
        ])) as [MtdSnapshot, HistorySnapshot, DailyHistorySnapshot, TargetsSnapshot];
        if (!active) return;
        setMtd(mtdJson);
        setHistory(histJson);
        setDailyHistory(dailyHistJson);
        setTargets(tgtJson);
      } catch (e) {
        if (!active) return;
        setError(e instanceof Error ? e.message : 'Failed to load dashboard data.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadSnapshots();
    return () => {
      active = false;
    };
  }, []);

  const pace = useMemo(() => computeTimePace(dhakaToday), [dhakaToday]);

  const partyOptions = useMemo(() => {
    const s = new Set<string>();
    mtd?.sales.forEach((r) => s.add(r.party));
    mtd?.undelivered.forEach((r) => s.add(r.party));
    history?.partyDirectory.forEach((p) => s.add(p));
    targets?.accountWiseTargets.forEach((row) => s.add(row.partyName));
    return [...s].sort();
  }, [mtd, history, targets]);
  const tusharPartyOptions = useMemo(
    () =>
      [
        ...new Set(
          (targets?.tusharPerformance?.parties ?? []).map((row) =>
            normalizePartyName(row.partyName)
          )
        ),
      ].sort(),
    [targets]
  );
  const tusharPartyKeys = useMemo(
    () => new Set(tusharPartyOptions.map((party) => normalizePartyName(party))),
    [tusharPartyOptions]
  );
  const visiblePartyOptions = tab === 'tushar' ? tusharPartyOptions : partyOptions;

  const brandOptions = useMemo(() => {
    const s = new Set<string>();
    mtd?.sales.forEach((r) => s.add(r.brand));
    mtd?.undelivered.forEach((r) => s.add(r.brand));
    history?.brandDirectory.forEach((b) => s.add(b));
    return [...s].sort();
  }, [mtd, history]);

  const skuOptions = useMemo(() => {
    const map = new Map<string, { code: string; name: string; brand: string }>();
    mtd?.sales.forEach((r) => {
      if (brandFilter !== 'ALL' && r.brand !== brandFilter) return;
      if (r.skuCode && !map.has(r.skuCode)) {
        map.set(r.skuCode, { code: r.skuCode, name: r.skuName || r.skuCode, brand: r.brand });
      }
    });
    mtd?.undelivered.forEach((r) => {
      if (brandFilter !== 'ALL' && r.brand !== brandFilter) return;
      if (r.skuCode && !map.has(r.skuCode)) {
        map.set(r.skuCode, { code: r.skuCode, name: r.skuName || r.skuCode, brand: r.brand });
      }
    });
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [mtd, brandFilter]);

  const q = search.trim().toLowerCase();

  const filteredSales = useMemo(() => {
    if (!mtd) return [];
    return mtd.sales.filter((r) => {
      if (partyFilter !== 'ALL' && r.party !== partyFilter) return false;
      if (brandFilter !== 'ALL' && r.brand !== brandFilter) return false;
      if (skuFilter !== 'ALL' && r.skuCode !== skuFilter) return false;
      if (
        q &&
        !r.party.toLowerCase().includes(q) &&
        !r.brand.toLowerCase().includes(q) &&
        !r.skuName.toLowerCase().includes(q) &&
        !r.skuCode.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [mtd, partyFilter, brandFilter, skuFilter, q]);

  const filteredUndelivered = useMemo(() => {
    if (!mtd) return [];
    return mtd.undelivered.filter((r) => {
      if (partyFilter !== 'ALL' && r.party !== partyFilter) return false;
      if (brandFilter !== 'ALL' && r.brand !== brandFilter) return false;
      if (skuFilter !== 'ALL' && r.skuCode !== skuFilter) return false;
      if (
        q &&
        !r.party.toLowerCase().includes(q) &&
        !r.brand.toLowerCase().includes(q) &&
        !r.skuName.toLowerCase().includes(q) &&
        !r.skuCode.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [mtd, partyFilter, brandFilter, skuFilter, q]);

  const targetList = targets?.targets ?? [];
  const accountWiseTargets = targets?.accountWiseTargets ?? [];
  const brandWiseTargets = targets?.brandWiseTargets ?? [];
  const accountWisePartyTargetRows = useMemo(
    () =>
      accountWiseTargets.map((row) => ({
        month: 'ALL',
        partyName: normalizePartyName(row.partyName),
        brand: 'ALL',
        sku: 'ALL',
        targetQty: 0,
        targetNsi: row.targetBdt,
        targetTp: 0,
      })),
    [accountWiseTargets]
  );
  const tusharAccountTargetRows = useMemo<TargetRow[]>(
    () =>
      (targets?.tusharPerformance?.parties ?? []).map((row) => ({
        month: 'ALL',
        partyName: normalizePartyName(row.partyName),
        brand: 'ALL',
        sku: 'ALL',
        targetQty: 0,
        targetNsi: row.targetBdt,
        targetTp: 0,
      })),
    [targets]
  );
  const tusharTargetRows = useMemo<TargetRow[]>(
    () => [
      ...tusharAccountTargetRows,
      ...(targets?.tusharPerformance?.brandWiseTargets ?? []).map((row) => ({
        month: 'ALL',
        partyName: 'ALL',
        brand: row.brandName,
        sku: 'ALL',
        targetQty: 0,
        targetNsi: row.targetBdt,
        targetTp: 0,
      })),
    ],
    [targets, tusharAccountTargetRows]
  );
  const selectedAccountWiseTargets = useMemo(() => {
    if (partyFilter === 'ALL') return accountWiseTargets;
    const selectedParty = normalizePartyName(partyFilter);
    return accountWiseTargets.filter(
      (row) => normalizePartyName(row.partyName) === selectedParty
    );
  }, [accountWiseTargets, partyFilter]);
  const accountWiseTargetNsi = useMemo(() => {
    if (partyFilter === 'ALL') {
      const snapshotTotal = targets?.accountWiseTargetTotalBdt;
      if (typeof snapshotTotal === 'number' && Number.isFinite(snapshotTotal)) {
        return snapshotTotal;
      }
    }
    return selectedAccountWiseTargets.reduce((total, row) => total + row.targetBdt, 0);
  }, [targets, partyFilter, selectedAccountWiseTargets]);
  const activeTarget = useMemo(
    () => {
      const resolved = resolveTarget(targetList, pace.yearMonth, partyFilter, brandFilter, skuFilter);
      const hasAccountWiseTarget =
        accountWiseTargets.length > 0 &&
        (partyFilter === 'ALL' || selectedAccountWiseTargets.length > 0);
      return {
        ...resolved,
        targetNsi: hasAccountWiseTarget ? accountWiseTargetNsi : 0,
        source: hasAccountWiseTarget
          ? partyFilter === 'ALL'
            ? ('global_all' as const)
            : ('exact' as const)
          : ('none' as const),
      };
    },
    [
      targetList,
      pace.yearMonth,
      partyFilter,
      brandFilter,
      skuFilter,
      accountWiseTargets,
      selectedAccountWiseTargets,
      accountWiseTargetNsi,
    ]
  );

  const metrics = useMemo(
    () => computeCollaborationMetrics(filteredSales, filteredUndelivered, activeTarget, pace),
    [filteredSales, filteredUndelivered, activeTarget, pace]
  );
  const tusharSales = useMemo(
    () =>
      filteredSales.filter((row) =>
        tusharPartyKeys.has(normalizePartyName(row.party, row.customerCode))
      ),
    [filteredSales, tusharPartyKeys]
  );
  const tusharUndelivered = useMemo(
    () =>
      filteredUndelivered.filter((row) =>
        tusharPartyKeys.has(normalizePartyName(row.party, row.customerCode))
      ),
    [filteredUndelivered, tusharPartyKeys]
  );
  const tusharTarget = useMemo(
    () =>
      resolveTarget(
        tusharTargetRows,
        pace.yearMonth,
        partyFilter,
        brandFilter,
        skuFilter
      ),
    [tusharTargetRows, pace.yearMonth, partyFilter, brandFilter, skuFilter]
  );
  const tusharMetrics = useMemo(
    () => computeCollaborationMetrics(tusharSales, tusharUndelivered, tusharTarget, pace),
    [tusharSales, tusharUndelivered, tusharTarget, pace]
  );

  const priorMonth = useMemo(
    () => (history ? getPriorMonthBucket(history.months, pace.yearMonth) : null),
    [history, pace.yearMonth]
  );

  const isGlobalView = partyFilter === 'ALL' && brandFilter === 'ALL' && skuFilter === 'ALL' && !q;

  const partyRows = useMemo(
    () => {
      const computedRows = buildDimensionBreakdown(
        'party',
        filteredSales,
        filteredUndelivered,
        accountWisePartyTargetRows,
        pace,
        priorMonth,
        partyFilter,
        'ALL'
      );
      const computedByParty = new Map(
        computedRows.map((row) => [normalizePartyName(row.key), row])
      );
      const sourceRows = accountWiseTargets
        .filter(
          (row) =>
            partyFilter === 'ALL' ||
            normalizePartyName(row.partyName) === normalizePartyName(partyFilter)
        )
        .flatMap((source) => {
          const key = normalizePartyName(source.partyName);
          const base = computedByParty.get(key);
          return base
            ? [
                applySheetDimensionValues(
                  base,
                  {
                    key,
                    label: source.partyName,
                    targetBdt: source.targetBdt,
                    salesBdt: source.salesBdt,
                    undeliveredBdt: source.undeliveredBdt,
                  },
                  pace
                ),
              ]
            : [];
        });
      return setSheetDimensionShares(sourceRows);
    },
    [
      filteredSales,
      filteredUndelivered,
      accountWisePartyTargetRows,
      accountWiseTargets,
      pace,
      priorMonth,
      partyFilter,
    ]
  );
  const tusharPartyRows = useMemo(
    () =>
      setSheetDimensionShares(
        buildDimensionBreakdown(
          'party',
          tusharSales,
          tusharUndelivered,
          tusharAccountTargetRows,
          pace,
          priorMonth,
          'ALL',
          'ALL'
        ).filter(
          (row) =>
            partyFilter === 'ALL' ||
            normalizePartyName(row.key) === normalizePartyName(partyFilter)
        )
      ),
    [
      tusharSales,
      tusharUndelivered,
      tusharAccountTargetRows,
      pace,
      priorMonth,
      partyFilter,
    ]
  );
  const tusharDailyHistory = useMemo<DailyHistorySnapshot | null>(() => {
    if (!mtd) return null;
    const days: DailyHistorySnapshot['days'] = {};
    for (const row of tusharSales) {
      const day = days[row.date] ?? {};
      const totals = day.salesDaily ?? { nsi: 0, tp: 0, qty: 0 };
      totals.nsi += row.nsi;
      totals.tp += row.tp;
      totals.qty += row.qty;
      day.salesDaily = totals;
      days[row.date] = day;
    }
    for (const row of tusharUndelivered) {
      const day = days[row.date] ?? {};
      const totals = day.undeliveredDaily ?? { nsi: 0, tp: 0, qty: 0 };
      totals.nsi += row.undeliveredNsi;
      totals.tp += row.undeliveredTp;
      totals.qty += row.undeliveredQty;
      day.undeliveredDaily = totals;
      days[row.date] = day;
    }
    return {
      generatedAt: mtd.generatedAt,
      timeZone: pace.timeZone,
      days,
    };
  }, [mtd, pace.timeZone, tusharSales, tusharUndelivered]);

  const brandWiseTargetRows = useMemo(
    () =>
      brandWiseTargets.map((row) => ({
        month: 'ALL',
        partyName: 'ALL',
        brand: row.brandName,
        sku: 'ALL',
        targetQty: 0,
        targetNsi: row.targetBdt,
        targetTp: 0,
      })),
    [brandWiseTargets]
  );

  const brandRows = useMemo(
    () => {
      const computedRows = buildDimensionBreakdown(
        'brand',
        filteredSales,
        filteredUndelivered,
        brandWiseTargetRows,
        pace,
        priorMonth,
        partyFilter,
        brandFilter
      );
      const computedByBrand = new Map(
        computedRows.map((row) => [row.key.trim().toLowerCase(), row])
      );
      const sourceRows = brandWiseTargets
        .filter(
          (row) =>
            brandFilter === 'ALL' ||
            row.brandName.trim().toLowerCase() === brandFilter.trim().toLowerCase()
        )
        .flatMap((source) => {
          const key = source.brandName.trim().toLowerCase();
          const base = computedByBrand.get(key);
          return base
            ? [
                applySheetDimensionValues(
                  base,
                  {
                    key: source.brandName,
                    label: source.brandName,
                    targetBdt: source.targetBdt,
                    salesBdt: source.salesBdt,
                    undeliveredBdt: source.undeliveredBdt,
                  },
                  pace
                ),
              ]
            : [];
        });
      return setSheetDimensionShares(sourceRows);
    },
    [
      filteredSales,
      filteredUndelivered,
      brandWiseTargetRows,
      brandWiseTargets,
      pace,
      priorMonth,
      partyFilter,
      brandFilter,
    ]
  );

  const skuRows = useMemo(
    () =>
      buildDimensionBreakdown(
        'sku',
        filteredSales,
        filteredUndelivered,
        targetList,
        pace,
        priorMonth,
        partyFilter,
        brandFilter
      ),
    [filteredSales, filteredUndelivered, targetList, pace, priorMonth, partyFilter, brandFilter]
  );

  const historicalTrend = useMemo(
    () =>
      history
        ? buildHistoricalTrend(history.months, partyFilter, brandFilter, skuFilter, {
            yearMonth: pace.yearMonth,
            salesNsi: metrics.salesNsi,
            salesQty: metrics.salesQty,
            salesTp: metrics.salesTp,
            undeliveredNsi: metrics.undeliveredNsi,
            projectedEomCombinedNsi: metrics.projectedEomCombinedNsi,
          })
        : [],
    [history, partyFilter, brandFilter, skuFilter, pace.yearMonth, metrics]
  );

  const priorMtdVals = useMemo(
    () => getPriorMtdValue(priorMonth, pace.daysElapsed, partyFilter, brandFilter, skuFilter),
    [priorMonth, pace.daysElapsed, partyFilter, brandFilter, skuFilter]
  );

  const activeFilterCount =
    (partyFilter !== 'ALL' ? 1 : 0) +
    (brandFilter !== 'ALL' ? 1 : 0) +
    (skuFilter !== 'ALL' ? 1 : 0) +
    (q ? 1 : 0);

  const filterSummary = isGlobalView
    ? 'All Key Accounts'
    : [
        partyFilter !== 'ALL' ? partyFilter : null,
        brandFilter !== 'ALL' ? brandFilter : null,
        skuFilter !== 'ALL' ? skuFilter : null,
      ]
        .filter(Boolean)
        .join(' · ') || 'Filtered';

  const resetFilters = () => {
    setPartyFilter('ALL');
    setBrandFilter('ALL');
    setSkuFilter('ALL');
    setSearch('');
  };
  const changeTab = (nextTab: TabKey) => {
    if (
      nextTab === 'tushar' &&
      partyFilter !== 'ALL' &&
      !tusharPartyKeys.has(normalizePartyName(partyFilter))
    ) {
      setPartyFilter('ALL');
    }
    setTab(nextTab);
  };

  const updateTargets = (snapshot: TargetsSnapshot) => {
    setTargets((current) => ({
      ...snapshot,
      tusharPerformance: snapshot.tusharPerformance ?? current?.tusharPerformance,
    }));
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3 text-slate-600">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-slate-200 border-t-blue-600" />
          <p className="text-sm font-medium">Loading Key Accounts Sales snapshots…</p>
        </div>
      </div>
    );
  }

  if (error || !mtd || !history || !targets) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-card">
          <h2 className="text-base font-bold text-rose-700">Data Snapshot Error</h2>
          <p className="mt-2 text-xs text-slate-600">{error ?? 'Missing data snapshots.'}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Sticky Executive Header */}
      <header className="sm:sticky sm:top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6">
          <div className="flex items-center justify-between gap-2 py-2.5 sm:flex-wrap sm:gap-3 sm:py-3">
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-brand-900 text-white shadow-sm">
                <BarChart3 className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-[13px] sm:text-base font-bold tracking-tight text-slate-900 leading-tight">
                  Tushar DashboardXACI
                </h1>
                <p className="hidden sm:block text-[11px] text-slate-500">
                  ACI Hygiene · Modern Trade
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                title="Time-Elapsed context uses today's Asia/Dhaka date"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 transition-colors tabular-nums"
              >
                <CalendarDays className="h-3.5 w-3.5 text-blue-600" />
                <span className="hidden sm:inline">
                  Data as of: {pace.asOfDate} · Dhaka elapsed: {formatPct(pace.timeElapsedPct)}
                </span>
                <span className="sm:hidden">
                  {pace.asOfDate.slice(5)} · {formatPct(pace.timeElapsedPct, 0)}
                </span>
              </button>

              <button
                onClick={() => setUploadOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors shadow-sm"
              >
                <Upload className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Import Excel</span>
                <span className="sm:hidden">Import</span>
              </button>
            </div>
          </div>

          {/* Primary Navigation Tabs */}
          <nav className="flex items-center gap-1 overflow-x-auto bi-scroll -mb-px">
            {TABS.map((t) => {
              const active = tab === t.key;
              return (
                <button
                  key={t.key}
                  onClick={() => changeTab(t.key)}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-blue-600 text-blue-700'
                      : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'
                  }`}
                >
                  {t.icon}
                  {t.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Global Filter Bar */}
      <div className="border-b border-slate-200 bg-slate-100/70">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 sm:hidden">
          <button
            type="button"
            onClick={() => setFiltersOpen((o) => !o)}
            aria-expanded={filtersOpen}
            className="flex w-full items-center justify-between py-2.5 text-xs font-semibold text-slate-700"
          >
            <span className="inline-flex items-center gap-1.5">
              <SlidersHorizontal className="h-3.5 w-3.5 text-blue-600" />
              Filters
              {activeFilterCount > 0 && (
                <span className="rounded-full bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {activeFilterCount}
                </span>
              )}
            </span>
            <span className="inline-flex items-center gap-1.5 pl-3 text-[11px] font-medium text-slate-500">
              <span className="max-w-[180px] truncate">{filterSummary}</span>
              <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${filtersOpen ? 'rotate-180' : ''}`} />
            </span>
          </button>
        </div>
        <div
          className={`mx-auto max-w-[1440px] px-4 pb-3 sm:px-6 sm:py-2.5 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5 ${
            filtersOpen ? 'flex flex-wrap items-center gap-2.5' : 'hidden'
          }`}
        >
          <div className="flex w-full items-center gap-1.5 sm:w-auto">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 w-10 sm:w-auto">Party</label>
            <select
              value={partyFilter}
              onChange={(e) => setPartyFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none min-w-0 flex-1 sm:max-w-[200px]"
            >
              <option value="ALL">
                {tab === 'tushar' ? 'All Tushar Accounts' : 'All Accounts'} ({visiblePartyOptions.length})
              </option>
              {visiblePartyOptions.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div className="flex w-full items-center gap-1.5 sm:w-auto">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 w-10 sm:w-auto">Brand</label>
            <select
              value={brandFilter}
              onChange={(e) => {
                setBrandFilter(e.target.value);
                setSkuFilter('ALL');
              }}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none min-w-0 flex-1 sm:max-w-[200px]"
            >
              <option value="ALL">All Brands ({brandOptions.length})</option>
              {brandOptions.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          <div className="flex w-full items-center gap-1.5 sm:w-auto">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 w-10 sm:w-auto">SKU</label>
            <select
              value={skuFilter}
              onChange={(e) => setSkuFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none min-w-0 flex-1 sm:max-w-[220px]"
            >
              <option value="ALL">All SKUs ({skuOptions.length})</option>
              {skuOptions.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.name} ({s.code})
                </option>
              ))}
            </select>
          </div>

          <div className="relative flex-1 min-w-full sm:min-w-[160px] sm:max-w-[260px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search party, brand, SKU…"
              className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
            />
          </div>

          {activeFilterCount > 0 && (
            <button
              onClick={resetFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition-colors"
            >
              <RotateCcw className="h-3 w-3" />
              Reset ({activeFilterCount})
            </button>
          )}
        </div>
      </div>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-3 sm:px-6 py-4 sm:py-5">
        {tab === 'overview' && (
          <OverviewTab
            metrics={metrics}
            pace={pace}
            dailyHistory={dailyHistory}
            salesRows={filteredSales}
            partyRows={partyRows}
            onSelectParty={(p) => setPartyFilter(p === partyFilter ? 'ALL' : p)}
          />
        )}

        {tab === 'tushar' && targets.tusharPerformance && (
          <div className="space-y-5">
            <OverviewTab
              metrics={tusharMetrics}
              pace={pace}
              dailyHistory={tusharDailyHistory}
              salesRows={tusharSales}
              partyRows={tusharPartyRows}
              onSelectParty={(party) =>
                setPartyFilter(party === partyFilter ? 'ALL' : party)
              }
            />
            <TusharBrandWiseDropdown
              rows={targets.tusharPerformance.brandWiseTargets}
            />
          </div>
        )}

        {tab === 'tushar' && !targets.tusharPerformance && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            Tushar performance data is unavailable. Run <code>npm run sync</code> to refresh snapshots.
          </div>
        )}

        {tab === 'parties' && (
          <PartiesTab
            rows={partyRows}
            pace={pace}
            onSelectParty={(p) => {
              setPartyFilter(p === partyFilter ? 'ALL' : p);
              setTab('overview');
            }}
          />
        )}

        {tab === 'brands' && (
          <BrandsSkusTab
            brandRows={brandRows}
            skuRows={skuRows}
            pace={pace}
            onSelectBrand={(b) => setBrandFilter(b === brandFilter ? 'ALL' : b)}
            onSelectSku={(s) => setSkuFilter(s === skuFilter ? 'ALL' : s)}
          />
        )}

        {tab === 'history' && (
          <HistoryTab
            trend={historicalTrend}
            priorFullNsi={priorMtdVals.priorFullNsi}
            priorMtdProratedNsi={priorMtdVals.priorMtdProratedNsi}
            priorMonthYearMonth={priorMonth?.yearMonth ?? null}
            currentSalesNsi={metrics.salesNsi}
            currentCombinedNsi={metrics.totalExpectedNsi}
            daysElapsed={pace.daysElapsed}
            filterSummary={filterSummary}
          />
        )}

      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-3">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 sm:px-6 text-[11px] text-slate-400">
          <span>
            Source: {mtd.sourceFile} ({mtd.salesCount.toLocaleString()} sales · {mtd.undeliveredCount.toLocaleString()} undelivered) ·{' '}
            {history.monthCount} historical months ({history.startMonth} to {history.endMonth})
          </span>
          <span>Sales &amp; Target Time-Pass Focus · Asia/Dhaka Context</span>
        </div>
      </footer>

      <UploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUpdateMtd={setMtd}
        onUpdateTargets={updateTargets}
      />
    </div>
  );
}
