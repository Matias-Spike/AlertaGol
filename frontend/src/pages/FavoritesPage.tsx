import { useCallback, useEffect, useState } from 'react';
import { Check, Search, Star, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api, League, MatchItem, Team } from '../api/client';
import { MatchCard, TeamBadge } from '../components/MatchCard';
import { useAuth } from '../context/AuthContext';
import { useLive } from '../context/LiveContext';

type SubTab = 'matches' | 'teams' | 'leagues';

const REGION_LABEL: Record<string, string> = {
  PERU_SUDAMERICA: 'Perú y Sudamérica',
  EUROPA: 'Europa',
  SELECCIONES: 'Selecciones',
};

export function FavoritesPage() {
  const {
    user,
    favoriteLeagueIds,
    favoriteTeamIds,
    toggleFavoriteLeague,
    toggleFavoriteTeam,
  } = useAuth();
  const { liveVersion } = useLive();

  const [subTab, setSubTab] = useState<SubTab>('matches');
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [leagues, setLeagues] = useState<League[]>([]);
  const [teamQuery, setTeamQuery] = useState('');

  const loadMatches = useCallback(async () => {
    if (!user) return;
    const res = await api.getMatches({ tab: 'favorites' });
    setMatches(res.matches);
  }, [user]);

  useEffect(() => {
    if (!user) return;
    void loadMatches();
  }, [user, loadMatches, liveVersion, favoriteLeagueIds.size, favoriteTeamIds.size]);

  useEffect(() => {
    api.getLeagues().then((res) => setLeagues(res.leagues)).catch(() => {});
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      api.getTeams(teamQuery.trim() || undefined).then((res) => setTeams(res.teams)).catch(() => {});
    }, 150);
    return () => window.clearTimeout(t);
  }, [teamQuery]);

  if (!user) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#111827] p-8 text-center">
        <Star className="mx-auto h-10 w-10 text-amber-300" />
        <h1 className="font-display mt-3 text-xl font-extrabold text-white">Tus Favoritos</h1>
        <p className="mt-1.5 text-sm text-slate-400">
          Inicia sesión para elegir tus equipos, ligas favoritas y seguir partidos puntuales.
        </p>
        <Link
          to="/auth"
          className="mt-5 inline-flex rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
        >
          Iniciar sesión o registrarme
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display flex items-center gap-2 text-2xl font-extrabold text-white">
          <Star className="h-6 w-6 text-amber-300 fill-amber-300/30" />
          Mis Favoritos
        </h1>
        <p className="mt-0.5 text-xs text-slate-400">
          {favoriteTeamIds.size} equipos • {favoriteLeagueIds.size} ligas • alertas personalizadas.
        </p>
      </div>

      {/* Sub-pestañas */}
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-white/5 p-1 border border-white/10">
        {(
          [
            { id: 'matches', label: 'Mis Partidos' },
            { id: 'teams', label: `Equipos (${favoriteTeamIds.size})` },
            { id: 'leagues', label: `Ligas (${favoriteLeagueIds.size})` },
          ] as Array<{ id: SubTab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`rounded-lg py-2 text-xs font-bold transition ${
              subTab === t.id ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'matches' && (
        <div className="space-y-3">
          {matches.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-8 text-center">
              <p className="text-sm font-semibold text-slate-200">Aún no sigues equipos ni partidos</p>
              <p className="mt-1 text-xs text-slate-400">
                Marca tus equipos favoritos, ligas o toca la ⭐ en cualquier partido.
              </p>
              <button
                type="button"
                onClick={() => setSubTab('teams')}
                className="mt-4 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950"
              >
                Elegir equipos favoritos
              </button>
            </div>
          ) : (
            matches.map((match) => <MatchCard key={match.id} match={match} onChanged={loadMatches} />)
          )}
        </div>
      )}

      {subTab === 'teams' && (
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={teamQuery}
              onChange={(e) => setTeamQuery(e.target.value)}
              placeholder="Buscar equipo (Alianza, Universitario, Real Madrid, Perú...)"
              className="w-full rounded-xl border border-white/10 bg-[#111827] py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {teams.map((team) => {
              const active = favoriteTeamIds.has(team.id);
              return (
                <button
                  key={team.id}
                  type="button"
                  onClick={() => void toggleFavoriteTeam(team.id)}
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-3 text-left transition ${
                    active
                      ? 'border-emerald-500/50 bg-emerald-500/15'
                      : 'border-white/10 bg-[#111827] hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <TeamBadge
                      name={team.name}
                      shortName={team.shortName}
                      color={team.badgeColor}
                      logoUrl={team.logoUrl}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-white">{team.name}</div>
                      <div className="truncate text-[11px] text-slate-400">{team.leagueName || 'Club'}</div>
                    </div>
                  </div>
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${
                      active
                        ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                        : 'border-white/15 text-slate-400'
                    }`}
                  >
                    {active ? <Check className="h-4 w-4 stroke-[3]" /> : <Star className="h-3.5 w-3.5" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {subTab === 'leagues' && (
        <div className="space-y-2">
          {leagues.map((league) => {
            const active = favoriteLeagueIds.has(league.id);
            return (
              <button
                key={league.id}
                type="button"
                onClick={() => void toggleFavoriteLeague(league.id)}
                className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition ${
                  active
                    ? 'border-emerald-500/50 bg-emerald-500/15'
                    : 'border-white/10 bg-[#111827] hover:bg-white/5'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/5 text-emerald-400">
                    <Trophy className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-white">{league.name}</div>
                    <div className="truncate text-[11px] text-slate-400">
                      {REGION_LABEL[league.region] || league.region} • {league.defaultBroadcastPe}
                    </div>
                  </div>
                </div>
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${
                    active
                      ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                      : 'border-white/15 text-slate-400'
                  }`}
                >
                  {active ? <Check className="h-4 w-4 stroke-[3]" /> : <Star className="h-3.5 w-3.5" />}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
