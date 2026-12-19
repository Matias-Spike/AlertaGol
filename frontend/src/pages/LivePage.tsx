import { useCallback, useEffect, useState } from 'react';
import { Flame, Radio, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api, MatchItem } from '../api/client';
import { MatchCard } from '../components/MatchCard';
import { RegionFilter, RegionPills } from '../components/RegionPills';
import { useAuth } from '../context/AuthContext';
import { useLive } from '../context/LiveContext';

export function LivePage() {
  const { user } = useAuth();
  const { liveVersion } = useLive();
  const [region, setRegion] = useState<RegionFilter>('ALL');
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await api.getMatches({ tab: 'live', region });
      setMatches(res.matches);
    } finally {
      setLoading(false);
    }
  }, [region]);

  useEffect(() => {
    void load();
  }, [load, liveVersion]);

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="font-display flex items-center gap-2 text-2xl font-extrabold text-white">
            <Flame className="h-6 w-6 text-rose-400" />
            En Vivo
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Marcadores al instante. Toca la estrella para recibir goles al toque.
          </p>
        </div>
        {matches.length > 0 && (
          <span className="rounded-full bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-rose-300 border border-rose-500/25">
            {matches.length} en juego
          </span>
        )}
      </div>

      <RegionPills value={region} onChange={setRegion} />

      {!user && (
        <Link
          to="/auth"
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
        <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-8 text-center">
          <Radio className="mx-auto h-9 w-9 text-slate-500" />
          <h2 className="mt-3 text-base font-bold text-white">No hay partidos en vivo ahora</h2>
          <p className="mt-1 text-xs text-slate-400">
            Revisa la pestaña Próximos o inicia un partido de prueba en el Simulador.
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <Link
              to="/upcoming"
              className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
            >
              Ver próximos
            </Link>
            {user?.role === 'ADMIN' && (
              <Link
                to="/admin"
                className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                Abrir Simulador
              </Link>
            )}
          </div>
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
