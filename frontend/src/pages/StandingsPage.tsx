import { useEffect, useState } from 'react';
import { ArrowLeft, Award, Table2 } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, League, LeagueLeadersResponse, LeagueStandingsResponse } from '../api/client';
import { RegionFilter, RegionPills } from '../components/RegionPills';

type StandingsSubTab = 'table' | 'goals' | 'assists';

const NO_STANDINGS_IDS = new Set([
  'fifa.friendly',
  'esp.copa_del_rey',
  'eng.fa',
  'concacaf.champions',
]);

function translateZoneNote(note: string): string {
  const n = note.trim();
  const lower = n.toLowerCase();
  if (lower === 'relegation') return 'Descenso';
  if (lower.includes('relegation playoff')) return 'Playoff de descenso';
  if (lower.includes('champions league qualifying')) return 'Clasificación Champions';
  if (lower.includes('champions league')) return 'Champions League';
  if (lower.includes('europa league')) return 'Europa League';
  if (lower.includes('conference league')) return 'Conference League';
  if (lower.includes('promotion')) return 'Ascenso';
  return n;
}

function zoneColor(note: string | null): string | null {
  if (!note) return null;
  const n = note.toLowerCase();
  if (n.includes('relegat') || n.includes('descens')) return 'border-l-rose-500';
  if (n.includes('sudamericana') || n.includes('europa league') || n.includes('conference') || n.includes('playoff') || n.includes('inter-confederation')) {
    return 'border-l-amber-400';
  }
  if (n.includes('champions') || n.includes('libertadores') || n.includes('qualif') || n.includes('advanc') || n.includes('round of') || n.includes('winner')) {
    return 'border-l-emerald-500';
  }
  return 'border-l-sky-400';
}

export function StandingsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialLeague = searchParams.get('league') || 'per.1';

  const [leagues, setLeagues] = useState<League[]>([]);
  const [region, setRegion] = useState<RegionFilter>('ALL');
  const [leagueId, setLeagueId] = useState(
    NO_STANDINGS_IDS.has(initialLeague) ? 'per.1' : initialLeague
  );
  const [subTab, setSubTab] = useState<StandingsSubTab>('table');
  const [data, setData] = useState<LeagueStandingsResponse | null>(null);
  const [leaders, setLeaders] = useState<LeagueLeadersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [leadersLoading, setLeadersLoading] = useState(false);

  useEffect(() => {
    api
      .getLeagues()
      .then((res) => setLeagues(res.leagues.filter((l) => l.hasStandings !== false)))
      .catch(() => {});
  }, []);

  const visibleLeagues =
    region === 'ALL' ? leagues : leagues.filter((l) => l.region === region);

  useEffect(() => {
    if (visibleLeagues.length > 0 && !visibleLeagues.some((l) => l.id === leagueId)) {
      setLeagueId(visibleLeagues[0].id);
      setSearchParams({ league: visibleLeagues[0].id }, { replace: true });
    }
  }, [region, visibleLeagues.length]);

  useEffect(() => {
    setLoading(true);
    setLeaders(null);
    api
      .getLeagueStandings(leagueId)
      .then((res) => setData(res))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [leagueId]);

  useEffect(() => {
    if (subTab === 'table' || leaders?.leagueId === leagueId) return;
    setLeadersLoading(true);
    api
      .getLeagueLeaders(leagueId)
      .then((res) => setLeaders(res))
      .catch(() => setLeaders(null))
      .finally(() => setLeadersLoading(false));
  }, [subTab, leagueId, leaders?.leagueId]);

  const selectLeague = (id: string) => {
    setLeagueId(id);
    setSearchParams({ league: id }, { replace: true });
  };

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
      </div>

      <div>
        <h1 className="font-display flex items-center gap-2 text-2xl font-extrabold text-white">
          <Table2 className="h-6 w-6 text-emerald-400" />
          Tablas de Posiciones
        </h1>
        <p className="mt-0.5 text-xs text-slate-400">
          Clasificación oficial en tiempo real desde ESPN.
        </p>
      </div>

      {/* Filtro por región + selector horizontal de ligas */}
      <RegionPills value={region} onChange={setRegion} />

      <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar scroll-strip">
        {visibleLeagues.map((l) => {
          const active = l.id === leagueId;
          return (
            <button
              key={l.id}
              type="button"
              onClick={() => selectLeague(l.id)}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                  : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              {l.name}
            </button>
          );
        })}
      </div>

      {/* Sub-pestañas: Posiciones | Goleadores | Asistencias */}
      <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-white/5 p-1">
        {(
          [
            { id: 'table', label: 'Posiciones' },
            { id: 'goals', label: 'Goleadores' },
            { id: 'assists', label: 'Asistencias' },
          ] as Array<{ id: StandingsSubTab; label: string }>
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

      {subTab !== 'table' ? (
        leadersLoading ? (
          <div className="h-64 animate-pulse rounded-2xl bg-white/5" />
        ) : !leaders ||
          !leaders.available ||
          (subTab === 'goals' ? leaders.goals : leaders.assists).length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-8 text-center text-sm text-slate-400">
            No hay ranking de {subTab === 'goals' ? 'goleadores' : 'asistencias'} disponible para esta liga ahora.
          </div>
        ) : (
          <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#111827]">
            <div className="flex items-center gap-2 border-b border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
              <Award className="h-4 w-4" />
              {subTab === 'goals' ? 'Máximos Goleadores' : 'Líderes en Asistencias'}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/5 text-[10px] font-bold uppercase text-slate-400">
                    <th className="py-2 pl-3 pr-1 w-8">#</th>
                    <th className="py-2 px-2">Jugador</th>
                    <th className="py-2 px-2 text-center">PJ</th>
                    <th className="py-2 pl-2 pr-3 text-center text-white">
                      {subTab === 'goals' ? 'GOLES' : 'ASIST.'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {(subTab === 'goals' ? leaders.goals : leaders.assists).map((row) => (
                    <tr
                      key={`${row.rank}-${row.playerName}`}
                      className={`hover:bg-white/[0.03] ${
                        row.rank <= 3 ? 'border-l-2 border-l-emerald-500' : 'border-l-2 border-l-transparent'
                      }`}
                    >
                      <td className="py-2.5 pl-2.5 pr-1 font-extrabold tabular-nums text-slate-400">
                        {row.rank === 1 ? '🥇' : row.rank === 2 ? '🥈' : row.rank === 3 ? '🥉' : row.rank}
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="flex items-center gap-2.5 min-w-[160px]">
                          {row.teamLogo ? (
                            <img
                              src={row.teamLogo}
                              alt={row.teamName}
                              className="h-5 w-5 shrink-0 object-contain"
                              loading="lazy"
                            />
                          ) : (
                            <span className="h-5 w-5 shrink-0 rounded bg-white/10" />
                          )}
                          <div className="min-w-0">
                            <div className="truncate font-bold text-white">{row.playerName}</div>
                            <div className="truncate text-[10px] text-slate-400">{row.teamName}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-center text-slate-300 tabular-nums">
                        {row.matchesPlayed ?? '-'}
                      </td>
                      <td className="py-2.5 pl-2 pr-3 text-center font-extrabold text-emerald-300 tabular-nums text-sm">
                        {row.value}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )
      ) : loading ? (
        <div className="h-64 animate-pulse rounded-2xl bg-white/5" />
      ) : !data || !data.available || data.groups.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-8 text-center text-sm text-slate-400">
          No hay tabla de posiciones disponible para esta competencia ahora.
        </div>
      ) : (
        <div className="space-y-4">
          {data.groups.map((group) => {
            const notes = Array.from(
              new Set(group.entries.map((e) => e.note).filter((n): n is string => Boolean(n)))
            );
            return (
              <section
                key={group.name}
                className="overflow-hidden rounded-2xl border border-white/10 bg-[#111827]"
              >
                <div className="border-b border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                  {group.name}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[11px] sm:text-xs">
                    <thead>
                      <tr className="border-b border-white/5 text-[10px] font-bold uppercase text-slate-400">
                        <th className="py-2 pl-2 pr-1 w-6">#</th>
                        <th className="py-2 px-1 sm:px-2">Equipo</th>
                        <th className="py-2 px-1 sm:px-1.5 text-center">PJ</th>
                        <th className="py-2 px-1 sm:px-1.5 text-center">G</th>
                        <th className="py-2 px-1 sm:px-1.5 text-center">E</th>
                        <th className="py-2 px-1 sm:px-1.5 text-center">P</th>
                        <th className="py-2 px-1 sm:px-1.5 text-center">DG</th>
                        <th className="py-2 pl-1 pr-2.5 sm:pr-3 text-center text-white">PTS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {group.entries.map((row) => {
                        const zone = zoneColor(row.note);
                        return (
                          <tr
                            key={`${row.rank}-${row.teamName}`}
                            className={`border-l-2 hover:bg-white/[0.03] ${zone || 'border-l-transparent'}`}
                          >
                            <td className="py-2.5 pl-1.5 pr-1 font-bold text-slate-400 tabular-nums">
                              {row.rank}
                            </td>
                            <td className="py-2.5 px-1 sm:px-2">
                              <div className="flex items-center gap-1.5 sm:gap-2 max-w-[118px] sm:max-w-none">
                                {row.teamLogo ? (
                                  <img
                                    src={row.teamLogo}
                                    alt={row.teamName}
                                    className="h-4 w-4 sm:h-5 sm:w-5 shrink-0 object-contain"
                                    loading="lazy"
                                  />
                                ) : (
                                  <span className="h-4 w-4 sm:h-5 sm:w-5 shrink-0 rounded bg-white/10" />
                                )}
                                <span className="truncate font-semibold text-white">{row.teamName}</span>
                              </div>
                            </td>
                            <td className="py-2.5 px-1 sm:px-1.5 text-center text-slate-300 tabular-nums">
                              {row.played}
                            </td>
                            <td className="py-2.5 px-1 sm:px-1.5 text-center text-emerald-300/90 tabular-nums">
                              {row.wins}
                            </td>
                            <td className="py-2.5 px-1 sm:px-1.5 text-center text-slate-400 tabular-nums">
                              {row.draws}
                            </td>
                            <td className="py-2.5 px-1 sm:px-1.5 text-center text-rose-300/80 tabular-nums">
                              {row.losses}
                            </td>
                            <td className="py-2.5 px-1 sm:px-1.5 text-center text-slate-300 tabular-nums">
                              {row.gd}
                            </td>
                            <td className="py-2.5 pl-1 pr-2.5 sm:pr-3 text-center font-extrabold text-white tabular-nums">
                              {row.points}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {notes.length > 0 && (
                  <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-white/5 bg-white/[0.02] px-3.5 py-2 text-[10px] text-slate-400">
                    {notes.slice(0, 4).map((note) => {
                      const z = zoneColor(note);
                      const dotClass =
                        z === 'border-l-rose-500'
                          ? 'bg-rose-500'
                          : z === 'border-l-amber-400'
                          ? 'bg-amber-400'
                          : z === 'border-l-emerald-500'
                          ? 'bg-emerald-500'
                          : 'bg-sky-400';
                      return (
                        <span key={note} className="inline-flex items-center gap-1.5">
                          <span className={`h-2 w-2 rounded-full ${dotClass}`} />
                          {translateZoneNote(note)}
                        </span>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
