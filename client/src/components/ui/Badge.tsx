import React from 'react';

type Variant = 'neutral' | 'indigo' | 'emerald' | 'amber' | 'rose' | 'slate';

const STYLES: Record<Variant, string> = {
  neutral: 'bg-slate-100/80 text-slate-700 border-slate-200/80',
  indigo: 'bg-indigo-50/90 text-indigo-700 border-indigo-200/80',
  emerald: 'bg-emerald-50/90 text-emerald-700 border-emerald-200/80',
  amber: 'bg-amber-50/90 text-amber-800 border-amber-200/80',
  rose: 'bg-rose-50/90 text-rose-700 border-rose-200/80',
  slate: 'bg-slate-900 text-white border-slate-900',
};

const DOT_COLORS: Record<Variant, string> = {
  neutral: 'bg-slate-400',
  indigo: 'bg-indigo-500',
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
  rose: 'bg-rose-500',
  slate: 'bg-white',
};

export function Badge({
  children,
  variant = 'neutral',
  dot = false,
  className = '',
}: {
  children: React.ReactNode;
  variant?: Variant;
  dot?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-medium rounded-full border leading-tight ${STYLES[variant]} ${className}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full ${DOT_COLORS[variant]}`} />}
      {children}
    </span>
  );
}

export function statusVariant(status: string): Variant {
  switch (status) {
    case 'active':
    case 'expanding':
    case 'completed':
    case 'processed':
    case 'retained':
    case 'success':
      return 'emerald';
    case 'at_risk':
    case 'overdue':
    case 'failed':
    case 'urgent':
    case 'high':
      return 'rose';
    case 'pending':
    case 'in_progress':
    case 'prospect':
    case 'medium':
    case 'demo':
      return 'amber';
    default:
      return 'neutral';
  }
}
