const AVATAR_TONES = [
  'bg-indigo-50 text-indigo-700 border-indigo-200/70',
  'bg-blue-50 text-blue-700 border-blue-200/70',
  'bg-emerald-50 text-emerald-700 border-emerald-200/70',
  'bg-amber-50 text-amber-700 border-amber-200/70',
  'bg-slate-100 text-slate-700 border-slate-200/80',
];

export function CompanyAvatar({
  name,
  size = 'md',
}: {
  name: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  const tone = AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];

  const sizeClass =
    size === 'sm'
      ? 'w-7 h-7 text-[11px] rounded-md'
      : size === 'lg'
      ? 'w-11 h-11 text-sm rounded-xl'
      : 'w-9 h-9 text-xs rounded-lg';

  return (
    <div className={`shrink-0 border font-semibold flex items-center justify-center ${tone} ${sizeClass}`}>
      {initials || '?'}
    </div>
  );
}

export function HealthBar({ score }: { score: number }) {
  const color =
    score >= 75 ? 'bg-emerald-500' : score >= 60 ? 'bg-amber-500' : 'bg-rose-500';
  const textColor =
    score >= 75 ? 'text-emerald-700' : score >= 60 ? 'text-amber-700' : 'text-rose-700';

  return (
    <div className="flex items-center gap-2">
      <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-300 ${color}`} style={{ width: `${score}%` }} />
      </div>
      <span className={`text-xs font-semibold tabular-nums ${textColor}`}>{score}</span>
    </div>
  );
}
