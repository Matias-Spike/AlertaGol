import { LeagueRegion } from '../api/client';

export type RegionFilter = 'ALL' | LeagueRegion;

const OPTIONS: Array<{ value: RegionFilter; label: string }> = [
  { value: 'ALL', label: 'Todas' },
  { value: 'PERU_SUDAMERICA', label: 'Perú y Sudamérica' },
  { value: 'EUROPA', label: 'Europa' },
  { value: 'RESTO_MUNDO', label: 'América y Mundo' },
  { value: 'SELECCIONES', label: 'Selecciones' },
];

export function RegionPills({
  value,
  onChange,
}: {
  value: RegionFilter;
  onChange: (val: RegionFilter) => void;
}) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar scroll-strip">
      {OPTIONS.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition border ${
              active
                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
