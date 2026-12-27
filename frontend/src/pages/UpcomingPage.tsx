import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarClock, Search } from 'lucide-react';
import { api, MatchItem } from '../api/client';
import { LeagueMatchGroups } from '../components/LeagueMatchGroup';
import { RegionFilter, RegionPills } from '../components/RegionPills';
import { useLive } from '../context/LiveContext';

type AgendaFilter = 'SCHEDULED' | 'TODAY' | 'TOMORROW' | 'YESTERDAY' | 'FINISHED';

function dayKeyLocal(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}

const AGENDA_TABS: Array<{ id: AgendaFilter; label: string }> = [
  { id: 'SCHEDULED', label: 'Próximos' },
  { id: 'TODAY', label: 'Hoy' },
  { id: 'TOMORROW', label: 'Mañana' },
  { id: 'YESTERDAY', label: 'Ayer' },
  { id: 'FINISHED', label: 'Finalizados' },
];

export function UpcomingPage() {
  const { liveVersion } = useLive();
  const [filter, setFilter] = useState<AgendaFilter>('SCHEDULED');
  const [region, setRegion] = useState<RegionFilter>('ALL');
  const [search, setSearch] = useState('');
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const apiTab =
        filter === 'SCHEDULED'
          ? 'scheduled'
          : filter === 'FINISHED'
          ? 'finished'
          : 'all';
      const res = await api.getMatches({ tab: apiTab, region, q: search.trim() || undefined });
      setMatches(res.matches);
    } finally {
      setLoading(false);
    }
  }, [filter, region, search]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), search ? 200 : 0);
    return () => window.clearTimeout(t);
  }, [load, liveVersion, search]);

  const displayedMatches = useMemo(() => {
    if (filter === 'SCHEDULED' || filter === 'FINISHED') return matches;
    const target = new Date();
    if (filter === 'YESTERDAY') target.setDate(target.getDate() - 1);
    if (filter === 'TOMORROW') target.setDate(target.getDate() + 1);
    const key = dayKeyLocal(target);
    return matches.filter((m) => dayKeyLocal(new Date(m.kickoffAt)) === key);
  }, [matches, filter]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display flex items-center gap-2 text-2xl font-extrabold text-white">
          <CalendarClock className="h-6 w-6 text-emerald-400" />
          Agenda y Resultados
        </h1>
        <p className="mt-0.5 text-xs text-slate-400">
          Organizado por liga con acceso directo a cada tabla de posiciones.
        </p>
      </div>

      {/* Una sola fila horizontal limpia */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar scroll-strip">
        {AGENDA_TABS.map((t) => {
          const active = filter === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setLoading(true);
                setFilter(t.id);
              }}
              className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold transition border ${
                active
                  ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                  : 'border-white/10 bg-[#111827] text-slate-300 hover:bg-white/10'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar equipo o liga..."
          className="w-full rounded-xl border border-white/10 bg-[#111827] py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none"
        />
      </div>

      <RegionPills value={region} onChange={setRegion} />

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-2xl border border-white/5 bg-white/5" />
          ))}
        </div>
      ) : displayedMatches.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-8 text-center text-sm text-slate-400">
          No hay partidos programados para este filtro.
          {filter !== 'FINISHED' && (
            <button
              type="button"
              onClick={() => setFilter('FINISHED')}
              className="mt-3 block mx-auto rounded-xl bg-white/10 px-4 py-1.5 text-xs font-bold text-white hover:bg-white/15"
            >
              Ver últimos resultados
            </button>
          )}
        </div>
      ) : (
        <LeagueMatchGroups matches={displayedMatches} onChanged={load} />
      )}
    </div>
  );
}
