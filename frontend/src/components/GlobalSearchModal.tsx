import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarClock, Check, Search, Star, Trophy, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { api, League, MatchItem, Team } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatKickoff, TeamBadge } from './MatchCard';

function normalize(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const TOP_LEAGUE_IDS = ['per.1', 'uefa.champions', 'eng.1', 'esp.1', 'conmebol.libertadores'];

export function GlobalSearchModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const { user, favoriteTeamIds, toggleFavoriteTeam } = useAuth();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [query, setQuery] = useState('');
  const [leagues, setLeagues] = useState<League[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setMatches([]);
    window.setTimeout(() => inputRef.current?.focus(), 40);
    if (leagues.length === 0) {
      api.getLeagues().then((r) => setLeagues(r.leagues)).catch(() => {});
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, leagues.length]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setTeams([]);
      setMatches([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const t = window.setTimeout(async () => {
      try {
        const [tRes, mRes] = await Promise.all([
          api.getTeams(trimmed),
          api.getMatches({ tab: 'all', q: trimmed }),
        ]);
        setTeams(tRes.teams.slice(0, 6));
        setMatches(mRes.matches.slice(0, 5));
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => window.clearTimeout(t);
  }, [open, query]);

  const filteredLeagues = useMemo(() => {
    const q = normalize(query);
    if (!q) return leagues.filter((l) => TOP_LEAGUE_IDS.includes(l.id));
    const qc = q.replace(/\s+/g, '');
    return leagues
      .filter((l) => {
        const hay = normalize(`${l.name} ${l.country}`);
        return hay.includes(q) || hay.replace(/\s+/g, '').includes(qc);
      })
      .slice(0, 4);
  }, [leagues, query]);

  if (!open) return null;

  const go = (to: string) => {
    onClose();
    navigate(to);
  };

  const hasResults = matches.length > 0 || teams.length > 0 || filteredLeagues.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 p-3 pt-14 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-3xl border border-white/15 bg-[#0f172a] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-emerald-400" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar equipo, partido o liga (ej. Alianza, Real Madrid, Champions)..."
            className="min-w-0 w-full flex-1 bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label="Cerrar buscador"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[70vh] overflow-y-auto p-3 space-y-4">
          {loading ? (
            <div className="space-y-2 py-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-12 animate-pulse rounded-xl bg-white/5" />
              ))}
            </div>
          ) : !hasResults && query.trim() ? (
            <p className="py-8 text-center text-xs text-slate-400">
              No encontramos partidos, equipos ni ligas para «{query}».
            </p>
          ) : (
            <>
              {/* Partidos */}
              {matches.length > 0 && (
                <section className="space-y-1.5">
                  <h3 className="flex items-center gap-1.5 px-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    <CalendarClock className="h-3.5 w-3.5 text-emerald-400" />
                    Partidos
                  </h3>
                  {matches.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => go(`/match/${m.id}`)}
                      className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/5 bg-white/[0.03] px-3 py-2 text-left transition hover:bg-white/10"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-white">
                          {m.homeTeam.name} vs {m.awayTeam.name}
                        </div>
                        <div className="truncate text-[10px] text-slate-400">{m.league.name}</div>
                      </div>
                      <span className="shrink-0 rounded-lg bg-white/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300 tabular-nums">
                        {m.status === 'SCHEDULED'
                          ? formatKickoff(m.kickoffAt)
                          : m.status === 'POSTPONED'
                          ? 'SUSP.'
                          : `${m.homeScore} - ${m.awayScore}`}
                      </span>
                    </button>
                  ))}
                </section>
              )}

              {/* Equipos */}
              {teams.length > 0 && (
                <section className="space-y-1.5">
                  <h3 className="px-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    Equipos
                  </h3>
                  {teams.map((t) => {
                    const isFav = favoriteTeamIds.has(t.id);
                    return (
                      <div
                        key={t.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-white/5 bg-white/[0.03] px-2.5 py-2 transition hover:bg-white/10"
                      >
                        <button
                          type="button"
                          onClick={() => go(`/team/${t.id}`)}
                          className="flex flex-1 items-center gap-2.5 text-left min-w-0"
                        >
                          <TeamBadge
                            name={t.name}
                            shortName={t.shortName}
                            color={t.badgeColor}
                            logoUrl={t.logoUrl}
                          />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold text-white">{t.name}</div>
                            <div className="truncate text-[10px] text-slate-400">
                              {t.leagueName || 'Club'}
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!user) {
                              go('/auth?mode=register');
                              return;
                            }
                            void toggleFavoriteTeam(t.id);
                          }}
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${
                            isFav
                              ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                              : 'border-white/15 text-slate-400 hover:text-amber-300'
                          }`}
                          aria-label={isFav ? 'Quitar de favoritos' : 'Agregar a favoritos'}
                        >
                          {isFav ? <Check className="h-3.5 w-3.5 stroke-[3]" /> : <Star className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    );
                  })}
                </section>
              )}

              {/* Ligas */}
              {filteredLeagues.length > 0 && (
                <section className="space-y-1.5">
                  <h3 className="flex items-center gap-1.5 px-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    <Trophy className="h-3.5 w-3.5 text-emerald-400" />
                    {query.trim() ? 'Ligas' : 'Ligas destacadas'}
                  </h3>
                  {filteredLeagues.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() =>
                        go(l.hasStandings ? `/standings?league=${encodeURIComponent(l.id)}` : '/upcoming')
                      }
                      className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/5 bg-white/[0.03] px-3 py-2 text-left transition hover:bg-white/10"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-white">{l.name}</div>
                        <div className="truncate text-[10px] text-slate-400">
                          {l.country} • {l.defaultBroadcastPe}
                        </div>
                      </div>
                      <span className="shrink-0 text-[10px] font-semibold text-emerald-300">
                        {l.hasStandings ? 'Ver tabla →' : 'Ver agenda →'}
                      </span>
                    </button>
                  ))}
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
