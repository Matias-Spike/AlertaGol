import { useCallback, useEffect, useState } from 'react';
import { CalendarClock, Flame, RefreshCw, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api, MatchItem } from '../api/client';
import { LeagueMatchGroups } from '../components/LeagueMatchGroup';
import { RegionFilter, RegionPills } from '../components/RegionPills';
import { useAuth } from '../context/AuthContext';
import { useLive } from '../context/LiveContext';

export function LivePage() {
  const { user } = useAuth();
  const { liveVersion } = useLive();
  const [region, setRegion] = useState<RegionFilter>('ALL');
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [upcomingPreview, setUpcomingPreview] = useState<MatchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.getMatches({ tab: 'live', region });
      setMatches(res.matches);
      if (res.matches.length === 0) {
        const upRes = await api.getMatches({ tab: 'scheduled', region });
        setUpcomingPreview(upRes.matches.slice(0, 4));
      } else {
        setUpcomingPreview([]);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [region]);

  useEffect(() => {
    void load();
  }, [load, liveVersion]);

  const handleManualRefresh = () => {
    setRefreshing(true);
    void load();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="font-display flex items-center gap-2 text-2xl font-extrabold text-white">
            <Flame className="h-6 w-6 text-rose-400" />
            En Vivo
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Marcadores al instante. Toca la ⭐ en cualquier partido para recibir alertas.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {matches.length > 0 && (
            <span className="rounded-full bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-rose-300 border border-rose-500/25">
              {matches.length} en juego
            </span>
          )}
          <button
            type="button"
            onClick={handleManualRefresh}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-300 transition hover:bg-white/10 hover:text-white"
            title="Actualizar marcadores"
            aria-label="Actualizar marcadores"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-emerald-400' : ''}`} />
          </button>
        </div>
      </div>

      <RegionPills value={region} onChange={setRegion} />

      {!user && (
        <Link
          to="/auth?mode=register"
          className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-gradient-to-r from-emerald-500/15 to-teal-500/10 p-3.5 transition hover:border-emerald-400/60"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white">Recibe goles en tu celular</div>
              <div className="text-xs text-slate-300 truncate">
                Crea tu cuenta gratis y activa Push o Telegram en 1 minuto.
              </div>
            </div>
          </div>
          <span className="shrink-0 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950">
            Entrar
          </span>
        </Link>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-2xl border border-white/5 bg-white/5" />
          ))}
        </div>
      ) : matches.length === 0 ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-white/10 bg-[#111827]/60 p-5 text-center">
            <CalendarClock className="mx-auto h-7 w-7 text-emerald-400" />
            <h2 className="mt-2 text-sm font-bold text-white">
              No hay partidos en juego en este momento
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Activa la ⭐ en los próximos encuentros para que te avisemos cuando inicien.
            </p>
          </div>

          {upcomingPreview.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                  Próximos partidos
                </h3>
                <Link
                  to="/upcoming"
                  className="text-xs font-semibold text-emerald-400 hover:text-emerald-300"
                >
                  Ver agenda →
                </Link>
              </div>
              <LeagueMatchGroups matches={upcomingPreview} onChanged={load} />
            </div>
          )}

          {upcomingPreview.length === 0 && (
            <div className="text-center">
              <Link
                to="/upcoming"
                className="inline-flex rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
              >
                Ver resultados recientes
              </Link>
            </div>
          )}
        </div>
      ) : (
        <LeagueMatchGroups matches={matches} onChanged={load} />
      )}
    </div>
  );
}
