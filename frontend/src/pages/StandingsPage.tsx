import { useEffect, useState } from 'react';
import { ArrowLeft, Table2 } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, League, LeagueStandingsResponse } from '../api/client';

export function StandingsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialLeague = searchParams.get('league') || 'per.1';

  const [leagues, setLeagues] = useState<League[]>([]);
  const [leagueId, setLeagueId] = useState(initialLeague);
  const [data, setData] = useState<LeagueStandingsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getLeagues().then((res) => setLeagues(res.leagues)).catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    api
      .getLeagueStandings(leagueId)
      .then((res) => setData(res))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [leagueId]);

  const selectLeague = (id: string) => {
    setLeagueId(id);
    setSearchParams({ league: id }, { replace: true });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate(-1)}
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

      {/* Selector horizontal de ligas */}
      <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        {leagues.map((l) => {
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

      {loading ? (
        <div className="h-64 animate-pulse rounded-2xl bg-white/5" />
      ) : !data || !data.available || data.groups.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-8 text-center text-sm text-slate-400">
          No hay tabla de posiciones disponible para esta competencia ahora.
        </div>
      ) : (
        <div className="space-y-4">
          {data.groups.map((group) => (
            <section
              key={group.name}
              className="overflow-hidden rounded-2xl border border-white/10 bg-[#111827]"
            >
              <div className="border-b border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                {group.name}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/5 text-[10px] font-bold uppercase text-slate-400">
                      <th className="py-2 pl-3 pr-1 w-8">#</th>
                      <th className="py-2 px-2">Equipo</th>
                      <th className="py-2 px-1.5 text-center">PJ</th>
                      <th className="py-2 px-1.5 text-center">G</th>
                      <th className="py-2 px-1.5 text-center">E</th>
                      <th className="py-2 px-1.5 text-center">P</th>
                      <th className="py-2 px-1.5 text-center">DG</th>
                      <th className="py-2 pl-1.5 pr-3 text-center text-white">PTS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {group.entries.map((row) => (
                      <tr key={`${row.rank}-${row.teamName}`} className="hover:bg-white/[0.03]">
                        <td className="py-2.5 pl-3 pr-1 font-bold text-slate-400 tabular-nums">
                          {row.rank}
                        </td>
                        <td className="py-2.5 px-2">
                          <div className="flex items-center gap-2 min-w-[140px]">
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
                            <span className="truncate font-semibold text-white">{row.teamName}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-1.5 text-center text-slate-300 tabular-nums">
                          {row.played}
                        </td>
                        <td className="py-2.5 px-1.5 text-center text-emerald-300/90 tabular-nums">
                          {row.wins}
                        </td>
                        <td className="py-2.5 px-1.5 text-center text-slate-400 tabular-nums">
                          {row.draws}
                        </td>
                        <td className="py-2.5 px-1.5 text-center text-rose-300/80 tabular-nums">
                          {row.losses}
                        </td>
                        <td className="py-2.5 px-1.5 text-center text-slate-300 tabular-nums">
                          {row.gd}
                        </td>
                        <td className="py-2.5 pl-1.5 pr-3 text-center font-extrabold text-white tabular-nums">
                          {row.points}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
