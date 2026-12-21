import React from 'react';

interface KpiCardProps {
  title: string;
  value: string;
  subtitle?: string;
  badge?: {
    text: string;
    tone: 'positive' | 'warning' | 'negative' | 'neutral' | 'info';
  };
  icon?: React.ReactNode;
  accent?: 'blue' | 'amber' | 'indigo' | 'emerald' | 'slate' | 'rose';
  footer?: React.ReactNode;
}

const TONE_CLASSES: Record<NonNullable<KpiCardProps['badge']>['tone'], string> = {
  positive: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  warning: 'bg-amber-50 text-amber-700 border-amber-200',
  negative: 'bg-rose-50 text-rose-700 border-rose-200',
  info: 'bg-blue-50 text-blue-700 border-blue-200',
  neutral: 'bg-slate-100 text-slate-600 border-slate-200',
};

const ACCENT_TOP: Record<NonNullable<KpiCardProps['accent']>, string> = {
  blue: 'border-t-blue-600',
  amber: 'border-t-amber-500',
  indigo: 'border-t-indigo-600',
  emerald: 'border-t-emerald-600',
  slate: 'border-t-slate-400',
  rose: 'border-t-rose-500',
};

export const KpiCard: React.FC<KpiCardProps> = ({
  title,
  value,
  subtitle,
  badge,
  icon,
  accent = 'blue',
  footer,
}) => {
  return (
    <div
      className={`group rounded-xl border border-slate-200 border-t-[3px] ${ACCENT_TOP[accent]} min-w-0 bg-white p-3 sm:p-4 shadow-card transition-shadow hover:shadow-card-hover flex flex-col justify-between`}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {title}
          </p>
          {icon && <div className="text-slate-400 group-hover:text-slate-600 transition-colors">{icon}</div>}
        </div>
        <div className="mt-2 flex items-baseline justify-between gap-2 flex-wrap">
          <span className="text-lg sm:text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {value}
          </span>
          {badge && (
            <span
              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${TONE_CLASSES[badge.tone]}`}
            >
              {badge.text}
            </span>
          )}
        </div>
        {subtitle && (
          <p className="mt-1 text-xs text-slate-500 tabular-nums leading-snug">{subtitle}</p>
        )}
      </div>
      {footer && (
        <div className="mt-3 border-t border-slate-100 pt-2 text-[11px] text-slate-500 tabular-nums">
          {footer}
        </div>
      )}
    </div>
  );
};
