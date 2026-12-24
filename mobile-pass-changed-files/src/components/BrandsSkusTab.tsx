import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DimensionBreakdownRow, TimePaceContext } from '../types/data';
import { BreakdownTable } from './BreakdownTable';
import { formatBdtCompact, formatBdtFull } from '../lib/formatters';
import { useIsMobile } from '../lib/useIsMobile';

interface BrandsSkusTabProps {
  brandRows: DimensionBreakdownRow[];
  skuRows: DimensionBreakdownRow[];
  pace: TimePaceContext;
  onSelectBrand: (brand: string) => void;
  onSelectSku: (sku: string) => void;
}

export const BrandsSkusTab: React.FC<BrandsSkusTabProps> = ({
  brandRows,
  skuRows,
  pace,
  onSelectBrand,
  onSelectSku,
}) => {
  const [subView, setSubView] = useState<'brand' | 'sku'>('brand');
  const isMobile = useIsMobile();
  const nameLimit = isMobile ? 14 : 22;

  const chartData = (subView === 'brand' ? brandRows : skuRows).slice(0, 10).map((r) => ({
    name: r.label.length > nameLimit ? `${r.label.slice(0, nameLimit - 1)}…` : r.label,
    fullName: r.label,
    Sales: Math.round(r.salesNsi),
    Undelivered: Math.round(r.undeliveredNsi),
    Target: Math.round(r.targetNsi),
  }));

  return (
    <div className="space-y-5">
      {/* Sub-view Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
          <button
            onClick={() => setSubView('brand')}
            className={`rounded-lg px-3 sm:px-4 py-1.5 text-xs font-semibold transition-all ${
              subView === 'brand'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Brand Performance ({brandRows.length})
          </button>
          <button
            onClick={() => setSubView('sku')}
            className={`rounded-lg px-3 sm:px-4 py-1.5 text-xs font-semibold transition-all ${
              subView === 'sku'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            SKU Performance ({skuRows.length})
          </button>
        </div>
        <p className="text-xs text-slate-500">
          Click any row to apply cross-filter across the dashboard.
        </p>
      </div>

      {/* Top 10 Stacked Chart */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card">
        <div className="mb-3">
          <h3 className="text-sm font-bold text-slate-900">
            Top 10 {subView === 'brand' ? 'Brands' : 'SKUs'} — Sales Till Date + Undelivered Collaboration
          </h3>
          <p className="text-xs text-slate-500">
            Ranked by Total Expected NSI ({pace.yearMonth})
          </p>
        </div>
        <div className="h-[340px] sm:h-[320px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              layout="vertical"
              margin={{ top: 5, right: 20, left: 0, bottom: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
              <XAxis
                type="number"
                tickFormatter={(v) => formatBdtCompact(Number(v)).replace('৳', '')}
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickLine={false}
                axisLine={{ stroke: '#e2e8f0' }}
              />
              <YAxis
                type="category"
                dataKey="name"
                width={isMobile ? 100 : 158}
                tick={{ fontSize: 11, fill: '#334155', fontWeight: 500 }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                formatter={(value: unknown, name: string) => [
                  formatBdtFull(Number(value)),
                  name,
                ]}
                labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName ?? ''}
                contentStyle={{
                  borderRadius: 10,
                  border: '1px solid #e2e8f0',
                  boxShadow: '0 8px 24px rgba(15,23,42,0.08)',
                  fontSize: 12,
                }}
              />
              <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} />
              <Bar dataKey="Sales" stackId="a" fill="#2563eb" barSize={18} />
              <Bar dataKey="Undelivered" stackId="a" fill="#f59e0b" radius={[0, 4, 4, 0]} barSize={18} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Table */}
      {subView === 'brand' ? (
        <BreakdownTable
          title="Brand Breakdown"
          subtitle="Includes Brand-level targets resolved via Party=ALL / SKU=ALL wildcards when configured"
          rows={brandRows}
          dimensionLabel="Brand"
          onSelectRow={onSelectBrand}
          exportName={`brands-performance-${pace.yearMonth}.csv`}
        />
      ) : (
        <BreakdownTable
          title="SKU Breakdown"
          subtitle="Detailed SKU-level MTD Sales (QTY, NSI, TP), Undelivered, and Prior MTD comparison"
          rows={skuRows}
          dimensionLabel="SKU Name / Code"
          onSelectRow={onSelectSku}
          exportName={`skus-performance-${pace.yearMonth}.csv`}
        />
      )}
    </div>
  );
};
