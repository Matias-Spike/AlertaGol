import { useCallback, useEffect, useState } from 'react';
import { CalendarClock, Search } from 'lucide-react';
import { api, MatchItem } from '../api/client';
import { MatchCard } from '../components/MatchCard';
import { RegionFilter, RegionPills } from '../components/RegionPills';
import { useLive } from '../context/LiveContext';

type StatusTab = 'scheduled' | 'finished' | 'upcoming';

export function UpcomingPage() {
  const { liveVersion } = useLive();
  const [statusTab, setStatusTab] = useState<StatusTab>('upcoming');
  const [region, setRegion] = useState<RegionFilter>('ALL');
  const [search, setSearch] = useState('');
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await api.getMatches({ tab: statusTab, region, q: search.trim() || undefined });
      setMatches(res.matches);
    } finally {
      setLoading(false);
    }
  }, [statusTab, region, search]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), search ? 200 : 0);
    return () => window.clearTimeout(t);
  }, [load, liveVersion, search]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display flex items-center gap-2 text-2xl font-extrabold text-white">
          <CalendarClock className="h-6 w-6 text-emerald-400" />
          Hoy y Próximos
        </h1>
        <p className="mt-0.5 text-xs text-slate-400">
          Liga 1, Libertadores, Sudamericana, Europa y Selecciones.
        </p>
      </div>

      {/* Sub-filtro Próximos / Finalizados / Todos */}
      <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-white/5 p-1">
        {(
          [
            { id: 'scheduled', label: 'Próximos' },
            { id: 'finished', label: 'Finalizados' },
            { id: 'upcoming', label: 'Todos' },
          ] as Array<{ id: StatusTab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setStatusTab(t.id)}
            className={`rounded-lg py-1.5 text-xs font-bold transition ${
              statusTab === t.id ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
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
      ) : matches.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-8 text-center text-sm text-slate-400">
          No se encontraron partidos para este filtro.
        </div>
      ) : (
        <div className="space-y-3">
          {matches.map((match) => (
            <MatchCard key={match.id} match={match} onChanged={load} />
          ))}
        </div>
      )}
    </div>
  );
}
