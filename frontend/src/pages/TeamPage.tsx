import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, Star, Table2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, MatchItem, Team } from '../api/client';
import { LeagueMatchGroups } from '../components/LeagueMatchGroup';
import { TeamBadge } from '../components/MatchCard';
import { useAuth } from '../context/AuthContext';
import { useLive } from '../context/LiveContext';

export function TeamPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, favoriteTeamIds, toggleFavoriteTeam } = useAuth();
  const { liveVersion } = useLive();

  const [team, setTeam] = useState<Team | null>(null);
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [tRes, mRes] = await Promise.all([
        api.getTeam(id),
        api.getMatches({ tab: 'all', teamId: id }),
      ]);
      setTeam(tRes.team);
      setMatches(mRes.matches);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el equipo');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setLoading(true);
  }, [id]);

  useEffect(() => {
    void load();
  }, [load, liveVersion]);

  const liveMatches = useMemo(
    () => matches.filter((m) => m.status === 'LIVE' || m.status === 'HALFTIME'),
    [matches]
  );
  const scheduledMatches = useMemo(
    () => matches.filter((m) => m.status === 'SCHEDULED'),
    [matches]
  );
  const finishedMatches = useMemo(
    () =>
      matches
        .filter((m) => m.status === 'FINISHED' || m.status === 'POSTPONED')
        .sort((a, b) => new Date(b.kickoffAt).getTime() - new Date(a.kickoffAt).getTime()),
    [matches]
  );

  const formDots = useMemo(() => {
    if (!id) return [];
    return finishedMatches
      .filter((m) => m.status === 'FINISHED')
      .slice(0, 5)
      .map((m) => {
        const isHome = m.homeTeam.id === id;
        const gf = isHome ? m.homeScore : m.awayScore;
        const ga = isHome ? m.awayScore : m.homeScore;
        if (gf > ga) return { key: m.id, label: 'G', cls: 'bg-emerald-500 text-slate-950' };
        if (gf < ga) return { key: m.id, label: 'P', cls: 'bg-rose-500 text-white' };
        return { key: m.id, label: 'E', cls: 'bg-amber-400 text-slate-950' };
      });
  }, [finishedMatches, id]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-36 animate-pulse rounded-3xl bg-white/5" />
        <div className="h-32 animate-pulse rounded-2xl bg-white/5" />
      </div>
    );
  }

  if (error || !team) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#111827] p-8 text-center">
        <p className="text-sm text-rose-300">{error || 'Equipo no encontrado'}</p>
        <Link
          to="/"
          className="mt-4 inline-flex rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950"
        >
          Volver a En Vivo
        </Link>
      </div>
    );
  }

  const isFav = favoriteTeamIds.has(team.id);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/'))}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver
        </button>

        {team.leagueId && (
          <Link
            to={`/standings?league=${encodeURIComponent(team.leagueId)}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/20"
          >
            <Table2 className="h-3.5 w-3.5" />
            Ver tabla
          </Link>
        )}
      </div>

      {/* Cabecera del club */}
      <section className="rounded-3xl border border-white/10 bg-gradient-to-b from-[#131c30] to-[#0f172a] p-5">
        <div className="flex flex-col items-center text-center gap-3 sm:flex-row sm:text-left sm:justify-between">
          <div className="flex flex-col items-center gap-3 sm:flex-row min-w-0">
            <div className="shrink-0">
              <TeamBadge
                name={team.name}
                shortName={team.shortName}
                color={team.badgeColor}
                logoUrl={team.logoUrl}
              />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-2xl font-extrabold text-white truncate">
                {team.name}
              </h1>
              <p className="text-xs text-slate-400">
                {team.leagueName || 'Club de fútbol'}
              </p>
              {formDots.length > 0 && (
                <div className="mt-2 flex items-center justify-center gap-1.5 sm:justify-start">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                    Racha
                  </span>
                  {formDots.map((d) => (
                    <span
                      key={d.key}
                      className={`flex h-5 w-5 items-center justify-center rounded-md text-[10px] font-extrabold ${d.cls}`}
                    >
                      {d.label}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!user) {
                navigate('/auth?mode=register');
                return;
              }
              void toggleFavoriteTeam(team.id);
            }}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold transition ${
              isFav
                ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                : 'border-white/15 bg-white/5 text-white hover:border-amber-400/50 hover:bg-white/10'
            }`}
          >
            {isFav ? (
              <>
                <Check className="h-4 w-4 stroke-[3]" />
                Siguiendo
              </>
            ) : (
              <>
                <Star className="h-4 w-4 text-amber-300" />
                Seguir equipo
              </>
            )}
          </button>
        </div>
      </section>

      {liveMatches.length > 0 && (
        <section className="space-y-2">
          <h2 className="px-1 text-xs font-extrabold uppercase tracking-wider text-rose-300">
            Jugando ahora
          </h2>
          <LeagueMatchGroups matches={liveMatches} onChanged={load} />
        </section>
      )}

      {scheduledMatches.length > 0 && (
        <section className="space-y-2">
          <h2 className="px-1 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
            Próximos partidos
          </h2>
          <LeagueMatchGroups matches={scheduledMatches} onChanged={load} />
        </section>
      )}

      {finishedMatches.length > 0 && (
        <section className="space-y-2">
          <h2 className="px-1 text-xs font-extrabold uppercase tracking-wider text-slate-300">
            Últimos resultados
          </h2>
          <LeagueMatchGroups matches={finishedMatches} onChanged={load} />
        </section>
      )}

      {matches.length === 0 && (
        <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-8 text-center text-sm text-slate-400">
          No hay partidos registrados para este equipo en la agenda reciente.
          <p className="mt-1 text-xs text-slate-500">
            Síguelo con la ⭐ para recibir alertas apenas vuelva a jugar.
          </p>
        </div>
      )}
    </div>
  );
}
