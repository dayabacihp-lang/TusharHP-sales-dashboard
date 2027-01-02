export interface ColumnMapDiagnostic {
  source: string;
  sheetName: string;
  totalHeaders: number;
  mapped: Record<string, string>;
  unmapped: string[];
  rowCount: number;
}

export interface SalesLineItem {
  date: string; // YYYY-MM-DD
  yearMonth: string; // YYYY-MM
  day: number;
  party: string; // Standardized Party Name
  rawParty: string;
  customerCode: string;
  brand: string;
  category: string;
  skuCode: string;
  skuName: string;
  packSize: string;
  invoiceNo: string;
  invoiceType: string;
  qty: number; // Billed QTY (Credit notes negative)
  bonusQty: number;
  nsi: number; // Net Sales Income (Credit notes negative)
  tp: number; // Trade Price / Net Value
}

export interface UndeliveredLineItem {
  date: string; // YYYY-MM-DD
  yearMonth: string; // YYYY-MM
  day: number;
  party: string; // Standardized Party Name
  rawParty: string;
  customerCode: string;
  brand: string;
  skuCode: string;
  skuName: string;
  packSize: string;
  invoiceNo: string;
  undeliveredQty: number;
  undeliveredBonusQty: number;
  undeliveredNsi: number;
  undeliveredNet: number;
  undeliveredTp: number;
}

export interface TargetRow {
  month: string; // YYYY-MM or "ALL"
  partyName: string; // Standardized Party Name or "ALL"
  brand: string; // Brand name or "ALL"
  sku: string; // SKU Code / SKU Name or "ALL"
  targetQty: number;
  targetNsi: number;
  targetTp: number;
}

export interface MtdSnapshot {
  generatedAt: string;
  asOfDate: string; // YYYY-MM-DD (derived max date from MTD data)
  month: string; // YYYY-MM
  sourceFile: string;
  salesCount: number;
  undeliveredCount: number;
  undeliveredTpTotal: number;
  diagnostics: ColumnMapDiagnostic[];
  sales: SalesLineItem[];
  undelivered: UndeliveredLineItem[];
}

export interface DailyHistoryTotals {
  nsi: number;
  tp: number;
  qty: number;
}

export interface DailyHistoryDay {
  salesTillDate?: DailyHistoryTotals;
  undeliveredTillDate?: DailyHistoryTotals;
  salesDaily?: DailyHistoryTotals;
  undeliveredDaily?: DailyHistoryTotals;
}

export interface DailyHistorySnapshot {
  generatedAt: string;
  timeZone: string;
  days: Record<string, DailyHistoryDay>;
}

export interface HistoryMonthBucket {
  yearMonth: string; // YYYY-MM
  fyLabel: string; // e.g., FY 2025-26
  totalQty: number;
  totalBonusQty: number;
  totalNsi: number;
  totalTp: number;
  salesOnlyNsi: number;
  creditNoteNsi: number;
  activeParties: number;
  activeSkus: number;
  dailyCumulative: Array<{ day: number; dailyNsi: number; cumNsi: number; dailyQty: number }>;
  byParty: Record<string, { qty: number; nsi: number; tp: number }>;
  byBrand: Record<string, { qty: number; nsi: number; tp: number }>;
  bySku: Record<string, { name: string; brand: string; qty: number; nsi: number; tp: number }>;
}

export interface HistorySnapshot {
  generatedAt: string;
  monthCount: number;
  startMonth: string;
  endMonth: string;
  sourceFiles: string[];
  diagnostics: ColumnMapDiagnostic[];
  months: HistoryMonthBucket[];
  partyDirectory: string[];
  brandDirectory: string[];
  skuDirectory: Array<{ code: string; name: string; brand: string }>;
}

export interface TargetsSnapshot {
  generatedAt: string;
  sourceFile: string;
  sheetName: string;
  isScaffoldedBaseline: boolean;
  note: string;
  targets: TargetRow[];
  accountWiseTargets: AccountWiseTargetViewRow[];
  accountWiseTargetTotalBdt: number;
  brandWiseTargets: BrandWiseTargetViewRow[];
  tusharPerformance?: TusharPerformanceSnapshot;
  accountWiseCollection: AccountCollectionRow[];
  matchingDiagnostics: TargetMatchingDiagnostic[];
  setupSheetNames: Record<string, string>;
}

export interface TusharPerformanceSnapshot {
  owner: string;
  assignedPartyCount: number;
  parties: TusharPartyPerformanceRow[];
  totals: {
    targetNsi: number;
    salesNsi: number;
    salesQty: number;
    salesTp: number;
    undeliveredNsi: number;
    undeliveredQty: number;
    undeliveredTp: number;
  };
  timePass: {
    asOfDate: string;
    daysElapsed: number;
    totalDaysInMonth: number;
    daysRemaining: number;
    timeElapsedPct: number;
    targetPaceNsi: number;
    achievementPct: number | null;
    combinedAchievementPct: number | null;
    paceVariancePct: number | null;
    averageDailySalesNsi: number;
    requiredDailyRunRateNsi: number;
  };
  brandWiseTargets: TusharBrandPerformanceRow[];
  diagnostics: {
    unmatchedParties: string[];
    noMtdActivityParties: string[];
    missingBrandRows: string[];
    missingBrandTargets: string[];
    missingBrandSheet: boolean;
  };
}

export interface TusharPartyPerformanceRow {
  partyName: string;
  targetBdt: number;
  salesNsi: number;
  salesQty: number;
  salesTp: number;
  undeliveredNsi: number;
  undeliveredQty: number;
  undeliveredTp: number;
  matched: boolean;
}

export interface TusharBrandPerformanceRow {
  brandName: string;
  rowType: 'brand' | 'subtotal' | 'grand_total';
  targetBdt: number;
  targetPresent: boolean;
  salesNsi: number;
  salesQty: number;
  salesTp: number;
  undeliveredNsi: number;
  undeliveredQty: number;
  undeliveredTp: number;
  combinedNsi: number;
  achievementPct: number | null;
}

export interface AccountWiseTargetViewRow {
  partyName: string;
  targetBdt: number;
  referenceAchievementBdt: number;
  salesBdt: number;
  undeliveredBdt: number;
  creditNoteBdt: number;
  matched: boolean;
}

export interface BrandWiseTargetViewRow {
  brandName: string;
  targetBdt: number;
  referenceAchievementBdt: number;
  salesBdt: number;
  undeliveredBdt: number;
  creditNoteBdt: number;
  matched: boolean;
}

export interface AccountCollectionRow {
  partyName: string;
  collectionBdt: number | null;
}

export interface TargetMatchingDiagnostic {
  dimension: 'account' | 'brand';
  name: string;
  matched: boolean;
  referenceAchievementBdt: number;
  tillDateAchievementBdt: number;
  varianceBdt: number;
  varianceCr: number;
  creditNoteBdt: number;
  flags: string[];
}

export interface TimePaceContext {
  asOfDate: string; // YYYY-MM-DD
  year: number;
  month: number; // 1-12
  yearMonth: string; // YYYY-MM
  daysElapsed: number;
  totalDaysInMonth: number;
  daysRemaining: number;
  timeElapsedPct: number; // 0..1
  timeZone: string;
}

export interface CollaborationMetrics {
  // MTD Actual Sales Till Date
  salesQty: number;
  salesBonusQty: number;
  salesNsi: number;
  salesTp: number;
  creditNoteNsi: number;
  // MTD Undelivered Till Date
  undeliveredQty: number;
  undeliveredBonusQty: number;
  undeliveredNsi: number;
  undeliveredNet: number;
  undeliveredTp: number;
  // Target
  targetQty: number;
  targetNsi: number;
  targetTp: number;
  targetSource: 'exact' | 'party_wildcard' | 'brand_wildcard' | 'global_all' | 'aggregated' | 'none';
  // Combined Collaboration
  totalExpectedQty: number;
  totalExpectedNsi: number;
  actualAchPct: number | null; // salesNsi / targetNsi
  undeliveredPct: number | null; // undeliveredNsi / targetNsi
  combinedAchPct: number | null; // totalExpectedNsi / targetNsi
  qtyActualAchPct: number | null;
  qtyCombinedAchPct: number | null;
  // Time-Pass
  timeElapsedPct: number;
  paceVarianceActualPct: number | null; // actualAchPct - timeElapsedPct
  paceVarianceCombinedPct: number | null; // combinedAchPct - timeElapsedPct
  projectedEomActualNsi: number;
  projectedEomCombinedNsi: number;
  projectedEomAchPct: number | null;
  // Required Daily Run Rate (RDR)
  currentDailyRunRate: number;
  rdrBeforeUndelivered: number | null;
  rdrAfterUndelivered: number | null;
  gapBeforeUndelivered: number;
  gapAfterUndelivered: number;
  // Status
  status: 'on_pace' | 'watch' | 'behind' | 'no_target';
}

export interface DimensionBreakdownRow extends CollaborationMetrics {
  key: string;
  label: string;
  sublabel?: string;
  brand?: string;
  priorMonthNsi: number | null;
  priorMtdProratedNsi: number | null;
  momVsPriorMtdPct: number | null;
  shareOfSalesPct: number;
  shareOfCombinedPct: number;
}

export interface DashboardFilters {
  month: string;
  party: string; // 'ALL' or specific party
  brand: string; // 'ALL' or specific brand
  sku: string; // 'ALL' or specific skuCode
  search: string;
}
