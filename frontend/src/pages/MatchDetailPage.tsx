import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  CalendarPlus,
  ChevronDown,
  Clock,
  ExternalLink,
  History,
  MapPin,
  Share2,
  ShieldCheck,
  Star,
  Tv,
  Users,
  Youtube,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  api,
  KeyEventItem,
  MatchEventItem,
  MatchEventType,
  MatchItem,
  MatchSummaryResponse,
  TeamLineup,
  TeamRecentForm,
} from '../api/client';
import { formatKickoff, TeamBadge } from '../components/MatchCard';
import { TacticalPitch } from '../components/TacticalPitch';
import { useAuth } from '../context/AuthContext';
import { useLive } from '../context/LiveContext';
import {
  buildGoogleCalendarUrl,
  buildYoutubeHighlightsUrl,
  extractTvDialsPe,
  resolveBroadcastPlatforms,
} from '../utils/broadcastDirectory';

type DetailTab = 'timeline' | 'stats' | 'lineups' | 'form';

const EVENT_META: Record<
  MatchEventType,
  { icon: string; label: string; tone: string }
> = {
  GOL: {
    icon: '⚽',
    label: '¡GOL!',
    tone: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  },
  GOL_ANULADO: {
    icon: '📺',
    label: 'VAR — Gol anulado',
    tone: 'border-orange-500/40 bg-orange-500/10 text-orange-300',
  },
  TARJETA_ROJA: {
    icon: '🟥',
    label: 'Tarjeta Roja',
    tone: 'border-rose-500/40 bg-rose-500/10 text-rose-300',
  },
  INICIO: {
    icon: '🟢',
    label: 'Inicio del partido',
    tone: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
  },
  RECORDATORIO: {
    icon: '⏰',
    label: 'Recordatorio 30m antes',
    tone: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-300',
  },
  MEDIO_TIEMPO: {
    icon: '⏸️',
    label: 'Medio Tiempo',
    tone: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  },
  FINAL: {
    icon: '🏁',
    label: 'Final del partido',
    tone: 'border-slate-500/40 bg-slate-500/15 text-slate-200',
  },
};

const KEY_EVENT_ICON: Record<KeyEventItem['type'], string> = {
  GOL: '⚽',
  GOL_ANULADO: '📺',
  AMARILLA: '🟨',
  ROJA: '🟥',
  CAMBIO: '🔄',
  INICIO: '🟢',
  FINAL: '🏁',
  OTRO: '•',
};

function PlayerBadges({ p }: { p: TeamLineup['starters'][number] }) {
  return (
    <span className="inline-flex items-center gap-1 shrink-0 text-[10px]">
      {p.goals > 0 && (
        <span className="rounded bg-emerald-500/20 px-1 py-0.5 font-bold text-emerald-300">
          ⚽{p.goals > 1 ? p.goals : ''}
        </span>
      )}
      {p.assists > 0 && (
        <span className="rounded bg-sky-500/20 px-1 py-0.5 font-bold text-sky-300">
          👟{p.assists > 1 ? p.assists : ''}
        </span>
      )}
      {p.yellowCards > 0 && <span title="Amarilla">🟨</span>}
      {p.redCards > 0 && <span title="Roja">🟥</span>}
    </span>
  );
}

function RecentFormCard({ form, accent }: { form: TeamRecentForm; accent: string }) {
  const dotClass = (r: 'W' | 'D' | 'L') =>
    r === 'W'
      ? 'bg-emerald-500 text-slate-950'
      : r === 'L'
      ? 'bg-rose-500 text-white'
      : 'bg-amber-400 text-slate-950';
  const label = (r: 'W' | 'D' | 'L') => (r === 'W' ? 'G' : r === 'L' ? 'P' : 'E');

  return (
    <section className="rounded-2xl border border-white/10 bg-[#111827] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2 border-b border-white/5 pb-2.5">
        <h3 className={`text-sm font-extrabold truncate ${accent}`}>{form.teamName}</h3>
        <div className="flex items-center gap-1 shrink-0">
          {form.matches.map((m, idx) => (
            <span
              key={idx}
              className={`flex h-5 w-5 items-center justify-center rounded-md text-[10px] font-extrabold ${dotClass(m.result)}`}
            >
              {label(m.result)}
            </span>
          ))}
        </div>
      </div>

      <div className="divide-y divide-white/5">
        {form.matches.map((m, idx) => (
          <div key={idx} className="flex items-center justify-between gap-2 py-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-extrabold ${dotClass(m.result)}`}
              >
                {label(m.result)}
              </span>
              <div className="min-w-0">
                <div className="truncate font-semibold text-white">
                  {m.isHome ? 'vs ' : '@ '}
                  {m.opponentName}
                </div>
                <div className="truncate text-[10px] text-slate-400">
                  {m.date
                    ? new Date(m.date).toLocaleDateString('es-PE', {
                        day: '2-digit',
                        month: 'short',
                      })
                    : ''}
                  {m.leagueName ? ` • ${m.leagueName}` : ''}
                </div>
              </div>
            </div>
            <span className="shrink-0 rounded-lg bg-white/5 px-2 py-0.5 font-extrabold text-white tabular-nums">
              {m.score}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

function LineupCard({ lineup }: { lineup: TeamLineup }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#111827] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2 border-b border-white/5 pb-2">
        <h3 className="text-sm font-extrabold text-white">{lineup.teamName}</h3>
        {lineup.formation && (
          <span className="rounded-lg bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
            {lineup.formation}
          </span>
        )}
      </div>

      <div>
        <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Titulares ({lineup.starters.length})
        </div>
        <div className="divide-y divide-white/5">
          {lineup.starters.map((p) => (
            <div key={`${p.jersey}-${p.name}`} className="flex items-center justify-between gap-2 py-1.5 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-6 text-center font-bold text-slate-400 tabular-nums">{p.jersey}</span>
                <span className="truncate font-semibold text-white">{p.name}</span>
                {p.subbedOut && <span className="text-[10px] text-rose-400">↓</span>}
                <PlayerBadges p={p} />
              </div>
              <span className="shrink-0 rounded bg-white/5 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
                {p.position}
              </span>
            </div>
          ))}
        </div>
      </div>

      {lineup.bench.length > 0 && (
        <div>
          <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Suplentes ({lineup.bench.length})
          </div>
          <div className="divide-y divide-white/5">
            {lineup.bench.map((p) => (
              <div key={`${p.jersey}-${p.name}`} className="flex items-center justify-between gap-2 py-1.5 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-6 text-center font-semibold text-slate-500 tabular-nums">
                    {p.jersey}
                  </span>
                  <span className="truncate text-slate-300">{p.name}</span>
                  {p.subbedIn && <span className="text-[10px] text-emerald-400">↑</span>}
                  <PlayerBadges p={p} />
                </div>
                <span className="shrink-0 text-[10px] text-slate-500">{p.position}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function MatchDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, followedMatchIds, toggleFollowMatch } = useAuth();
  const { liveVersion } = useLive();

  const [tab, setTab] = useState<DetailTab>('timeline');
  const [match, setMatch] = useState<MatchItem | null>(null);
  const [events, setEvents] = useState<MatchEventItem[]>([]);
  const [summary, setSummary] = useState<MatchSummaryResponse | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [shareMsg, setShareMsg] = useState('');
  const [showDials, setShowDials] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const res = await api.getMatchDetail(id);
      setMatch(res.match);
      setEvents(res.events);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el partido');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load, liveVersion]);

  const loadedSummaryIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!id) return;
    const isNewMatch = loadedSummaryIdRef.current !== id;
    if (isNewMatch) {
      loadedSummaryIdRef.current = id;
      setSummaryLoading(true);
      setSummary(null);
    }
    api
      .getMatchSummary(id)
      .then((res) => setSummary(res))
      .catch(() => {
        if (isNewMatch) setSummary(null);
      })
      .finally(() => setSummaryLoading(false));
  }, [id, liveVersion]);

  const handleShare = async () => {
    if (!match) return;
    const url = window.location.href;
    const text = `${match.homeTeam.name} ${
      match.status === 'SCHEDULED' ? 'vs' : `${match.homeScore}-${match.awayScore}`
    } ${match.awayTeam.name} • ${match.league.name} (AlertaGol)`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'AlertaGol', text, url });
      } else {
        await navigator.clipboard.writeText(url);
        setShareMsg('¡Enlace copiado!');
        window.setTimeout(() => setShareMsg(''), 2500);
      }
    } catch {
      // cancelado por usuario
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-44 animate-pulse rounded-2xl bg-white/5" />
        <div className="h-28 animate-pulse rounded-2xl bg-white/5" />
        <div className="h-48 animate-pulse rounded-2xl bg-white/5" />
      </div>
    );
  }

  if (error || !match) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#111827] p-8 text-center">
        <p className="text-sm text-rose-300">{error || 'Partido no encontrado'}</p>
        <Link to="/" className="mt-4 inline-flex rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950">
          Volver a En Vivo
        </Link>
      </div>
    );
  }

  const isFollowed = followedMatchIds.has(match.id) || match.isFollowed;
  const isLive = match.status === 'LIVE';
  const liveLabel = match.displayClock || (match.minute ? `${match.minute}'` : 'EN VIVO');
  const hasStats = Boolean(summary?.stats.length);
  const hasLineups = Boolean(summary?.lineups.home || summary?.lineups.away);
  const hasRecentForm = Boolean(summary?.recentForm?.home || summary?.recentForm?.away);
  const homeGoals = events
    .filter((e) => e.type === 'GOL' && e.teamSide === 'HOME')
    .sort((a, b) => (a.minute ?? 0) - (b.minute ?? 0));
  const awayGoals = events
    .filter((e) => e.type === 'GOL' && e.teamSide === 'AWAY')
    .sort((a, b) => (a.minute ?? 0) - (b.minute ?? 0));

  return (
    <div className="space-y-4">
      {/* Barra superior */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/'))}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleShare()}
            className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
            title="Compartir partido"
            aria-label="Compartir partido"
          >
            <Share2 className="h-3.5 w-3.5" />
            {shareMsg && <span className="text-[11px] text-emerald-300">{shareMsg}</span>}
          </button>

          <button
            type="button"
            onClick={async () => {
              if (!user) {
                navigate('/auth');
                return;
              }
              await toggleFollowMatch(match.id);
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-bold transition ${
              isFollowed
                ? 'border-amber-400/60 bg-amber-400/20 text-amber-200'
                : 'border-white/15 bg-white/5 text-slate-200 hover:border-amber-400/40'
            }`}
          >
            <Star className={`h-4 w-4 ${isFollowed ? 'fill-amber-300 text-amber-300' : ''}`} />
            {isFollowed ? 'Siguiendo' : 'Seguir este partido'}
          </button>
        </div>
      </div>

      {/* Cabecera de marcador */}
      <section className="rounded-3xl border border-white/10 bg-gradient-to-b from-[#131c30] to-[#0f172a] p-5 shadow-xl">
        <div className="flex items-center justify-center gap-2 text-xs font-semibold text-slate-400">
          {match.league.hasStandings !== false ? (
            <Link
              to={`/standings?league=${encodeURIComponent(match.league.id)}`}
              className="hover:text-emerald-300"
            >
              {match.league.name}
            </Link>
          ) : (
            <span>{match.league.name}</span>
          )}
          {match.provider === 'SIMULATOR' && (
            <span className="rounded-md bg-indigo-500/20 px-1.5 py-0.5 text-[10px] text-indigo-300">
              DEMO
            </span>
          )}
        </div>

        <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-start gap-3">
          <Link
            to={`/team/${match.homeTeam.id}`}
            className="flex flex-col items-center text-center gap-2 rounded-2xl p-1 transition hover:bg-white/5"
          >
            <TeamBadge
              name={match.homeTeam.name}
              shortName={match.homeTeam.shortName}
              color={match.homeTeam.badgeColor}
              logoUrl={match.homeTeam.logoUrl}
            />
            <span className="text-sm font-bold text-white leading-tight">{match.homeTeam.name}</span>
          </Link>

          <div className="flex flex-col items-center gap-1.5 pt-1">
            {match.status === 'POSTPONED' ? (
              <div className="font-display text-lg font-extrabold text-amber-300">
                Suspendido
              </div>
            ) : match.status === 'SCHEDULED' ? (
              <div className="font-display text-2xl font-extrabold text-emerald-300">
                {formatKickoff(match.kickoffAt)}
              </div>
            ) : (
              <div className="font-display flex items-center gap-2 text-4xl font-extrabold text-white tabular-nums">
                <span>{match.homeScore}</span>
                <span className="text-2xl text-slate-500">-</span>
                <span>{match.awayScore}</span>
              </div>
            )}

            {isLive && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/20 px-2.5 py-0.5 text-[11px] font-bold text-rose-300 border border-rose-500/30">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-400 animate-pulse" />
                {liveLabel}
              </span>
            )}
            {match.status === 'HALFTIME' && (
              <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                MEDIO TIEMPO
              </span>
            )}
            {match.status === 'FINISHED' && (
              <span className="rounded-full bg-slate-700/70 px-2.5 py-0.5 text-[11px] font-bold text-slate-200">
                FINAL
              </span>
            )}
            {match.status === 'POSTPONED' && (
              <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-300 border border-amber-500/30">
                POSTERGADO
              </span>
            )}
            {match.status === 'SCHEDULED' && (
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-slate-300">
                Por iniciar
              </span>
            )}
          </div>

          <Link
            to={`/team/${match.awayTeam.id}`}
            className="flex flex-col items-center text-center gap-2 rounded-2xl p-1 transition hover:bg-white/5"
          >
            <TeamBadge
              name={match.awayTeam.name}
              shortName={match.awayTeam.shortName}
              color={match.awayTeam.badgeColor}
              logoUrl={match.awayTeam.logoUrl}
            />
            <span className="text-sm font-bold text-white leading-tight">{match.awayTeam.name}</span>
          </Link>
        </div>

        {(homeGoals.length > 0 || awayGoals.length > 0) && (
          <div className="mt-3 grid grid-cols-2 gap-3 border-t border-white/5 pt-2.5 text-[11px] text-slate-300">
            <div className="space-y-0.5 text-left">
              {homeGoals.map((g) => (
                <div key={g.id} className="truncate">
                  ⚽ {g.playerName || 'Gol'}{' '}
                  {g.minute ? <span className="font-bold text-emerald-300">{g.minute}'</span> : null}
                </div>
              ))}
            </div>
            <div className="space-y-0.5 text-right">
              {awayGoals.map((g) => (
                <div key={g.id} className="truncate">
                  {g.minute ? <span className="font-bold text-emerald-300">{g.minute}' </span> : null}
                  {g.playerName || 'Gol'} ⚽
                </div>
              ))}
            </div>
          </div>
        )}

        {(match.venue || summary?.attendance) && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t border-white/5 pt-3 text-xs text-slate-400">
            {match.venue && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-emerald-400/80" />
                {match.venue}
              </span>
            )}
            {summary?.attendance && (
              <span className="inline-flex items-center gap-1 text-slate-300">
                <Users className="h-3.5 w-3.5 text-emerald-400/80" />
                {summary.attendance.toLocaleString('es-PE')} esp.
              </span>
            )}
          </div>
        )}
      </section>

      {/* 4 Pestañas: Resumen | Stats | XI | Racha */}
      <div className="grid grid-cols-4 gap-1 rounded-xl border border-white/10 bg-white/5 p-1">
        <button
          type="button"
          onClick={() => setTab('timeline')}
          className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-bold transition ${
            tab === 'timeline' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
          }`}
        >
          <Clock className="h-3.5 w-3.5" /> Resumen
        </button>
        <button
          type="button"
          onClick={() => setTab('stats')}
          className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-bold transition ${
            tab === 'stats' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
          }`}
        >
          <BarChart3 className="h-3.5 w-3.5" /> Stats
        </button>
        <button
          type="button"
          onClick={() => setTab('lineups')}
          className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-bold transition ${
            tab === 'lineups' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
          }`}
        >
          <Users className="h-3.5 w-3.5" /> XI
        </button>
        <button
          type="button"
          onClick={() => setTab('form')}
          className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-bold transition ${
            tab === 'form' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
          }`}
        >
          <History className="h-3.5 w-3.5" /> Racha
        </button>
      </div>

      {tab === 'timeline' && (() => {
        const platforms = resolveBroadcastPlatforms(match.broadcast.channelPe);
        const tvDials = extractTvDialsPe(platforms);
        const isOnAir = match.status === 'LIVE' || match.status === 'HALFTIME';

        return (
        <>
          {/* Sección legal interactiva: Dónde verlo en Perú */}
          <section className="rounded-2xl border border-emerald-500/25 bg-[#0e1920] p-4 space-y-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
                <Tv className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h2 className="text-sm font-bold text-white">Dónde verlo en Perú</h2>
                  {isOnAir ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-300 border border-rose-500/30">
                      <span className="h-1.5 w-1.5 rounded-full bg-rose-400 animate-pulse" />
                      En emisión
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                      <ShieldCheck className="h-3 w-3" /> Oficial
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm font-extrabold text-emerald-200">
                  {match.broadcast.channelPe}
                </p>
              </div>
            </div>

            {match.broadcast.officialStreamUrl && (
              <a
                href={match.broadcast.officialStreamUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600/90 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-rose-500"
              >
                <Youtube className="h-4 w-4" />
                {match.broadcast.officialStreamLabel || 'Ver transmisión o resumen oficial'}
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}

            {/* Botones directos a plataformas y señales oficiales (abren la app si está instalada) */}
            {platforms.length > 0 && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {platforms.map((p) => (
                  <a
                    key={p.id}
                    href={p.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                      p.free
                        ? 'border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25'
                        : 'border-white/10 bg-white/[0.04] hover:border-emerald-400/40 hover:bg-white/[0.08]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-white">{p.name}</div>
                      <div
                        className={`text-[10px] font-semibold ${
                          p.free ? 'text-emerald-300' : 'text-slate-400'
                        }`}
                      >
                        {p.tag}
                      </div>
                    </div>
                    <ExternalLink
                      className={`h-3.5 w-3.5 shrink-0 ${
                        p.free ? 'text-emerald-300' : 'text-slate-400'
                      }`}
                    />
                  </a>
                ))}
              </div>
            )}

            {/* Acción inteligente según el estado del partido */}
            {match.status === 'FINISHED' && (
              <a
                href={buildYoutubeHighlightsUrl(
                  match.homeTeam.name,
                  match.awayTeam.name,
                  match.league.name
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/15 px-4 py-2.5 text-xs font-bold text-rose-200 transition hover:bg-rose-500/25"
              >
                <Youtube className="h-4 w-4 text-rose-400" />
                Ver resumen y goles en YouTube
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}

            {match.status === 'SCHEDULED' && (
              <a
                href={buildGoogleCalendarUrl(match)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-sky-500/35 bg-sky-500/10 px-4 py-2.5 text-xs font-bold text-sky-200 transition hover:bg-sky-500/20"
              >
                <CalendarPlus className="h-4 w-4 text-sky-300" />
                Agendar en Google Calendar
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}

            {/* Guía desplegable de números de canal en Perú */}
            {(tvDials.length > 0 || match.broadcast.notes) && (
              <div className="border-t border-white/10 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDials((v) => !v)}
                  className="flex w-full items-center justify-between gap-2 text-[11px] font-semibold text-slate-300 hover:text-white"
                >
                  <span>📺 Guía de canales en TV por cable / abierta (Perú)</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                      showDials ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {showDials && (
                  <div className="mt-2 space-y-1 rounded-xl bg-black/25 p-2.5 text-[11px] text-slate-300">
                    {tvDials.map((dial) => (
                      <div key={dial} className="leading-snug">
                        • {dial}
                      </div>
                    ))}
                    {match.broadcast.notes && (
                      <p className="pt-1 text-[10px] text-slate-400">{match.broadcast.notes}</p>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Eventos principales del partido */}
          <section className="rounded-2xl border border-white/10 bg-[#111827] p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                <Clock className="h-4 w-4 text-emerald-400" />
                Minuto a minuto
              </h2>
              <span className="text-[11px] text-slate-400">{events.length} eventos</span>
            </div>

            {events.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-400">
                Aún no hay goles o rojas registradas para este partido.
              </p>
            ) : (
              <div className="space-y-2.5">
                {events.map((evt) => {
                  const meta = EVENT_META[evt.type];
                  const teamLabel =
                    evt.teamSide === 'HOME'
                      ? match.homeTeam.name
                      : evt.teamSide === 'AWAY'
                      ? match.awayTeam.name
                      : null;
                  return (
                    <div
                      key={evt.id}
                      className={`flex items-start gap-3 rounded-xl border p-3 ${meta.tone}`}
                    >
                      <div className="flex flex-col items-center shrink-0 min-w-[38px]">
                        <span className="text-lg leading-none">{meta.icon}</span>
                        {evt.minute ? (
                          <span className="mt-1 text-[11px] font-extrabold tabular-nums">
                            {evt.minute}'
                          </span>
                        ) : null}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold">
                            {meta.label}
                            {teamLabel ? ` • ${teamLabel}` : ''}
                          </span>
                          {evt.scoreSnapshot && (
                            <span className="rounded-md bg-black/30 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                              {evt.scoreSnapshot}
                            </span>
                          )}
                        </div>
                        {evt.playerName && (
                          <div className="mt-0.5 text-sm font-bold text-white">
                            {evt.playerName}
                            {evt.assistName && (
                              <span className="text-xs font-normal text-slate-300">
                                {' '}
                                (asist. {evt.assistName})
                              </span>
                            )}
                          </div>
                        )}
                        {evt.detail && <div className="mt-0.5 text-xs text-slate-200/80">{evt.detail}</div>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Incidencias extendidas de ESPN (Amarillas, Cambios, etc.) */}
          {summary && summary.keyEvents.length > 0 && (
            <section className="rounded-2xl border border-white/10 bg-[#111827] p-4">
              <h2 className="mb-3 text-sm font-bold text-white">
                Incidencias completas (amarillas, cambios)
              </h2>
              <div className="space-y-2">
                {summary.keyEvents.slice(0, 25).map((ke) => (
                  <div
                    key={ke.id}
                    className="flex items-start gap-2.5 rounded-xl bg-white/[0.03] px-3 py-2 text-xs"
                  >
                    <span className="shrink-0 w-9 font-bold text-emerald-300 tabular-nums">
                      {ke.clock || ''}
                    </span>
                    <span className="shrink-0">{KEY_EVENT_ICON[ke.type]}</span>
                    <div className="min-w-0">
                      {ke.teamName && (
                        <span className="font-bold text-white mr-1">{ke.teamName}:</span>
                      )}
                      <span className="text-slate-300">{ke.text}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
        );
      })()}

      {tab === 'stats' && (
        <section className="rounded-2xl border border-white/10 bg-[#111827] p-4 space-y-4">
          {summaryLoading ? (
            <div className="space-y-3 py-2">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-6 animate-pulse rounded-lg bg-white/5" />
              ))}
            </div>
          ) : !hasStats ? (
            <p className="py-8 text-center text-xs text-slate-400">
              {match.status === 'SCHEDULED'
                ? 'Las estadísticas se activan cuando inicie el partido.'
                : 'Estadísticas no disponibles todavía para este partido.'}
            </p>
          ) : (
            <>
              <div className="flex items-center justify-between border-b border-white/5 pb-2.5 text-[11px] font-bold">
                <span className="inline-flex items-center gap-1.5 text-emerald-300 truncate">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 shrink-0" />
                  {match.homeTeam.name}
                </span>
                <span className="inline-flex items-center gap-1.5 text-sky-300 truncate">
                  {match.awayTeam.name}
                  <span className="h-2.5 w-2.5 rounded-full bg-sky-500 shrink-0" />
                </span>
              </div>
              {summary!.stats.map((s) => {
                const rawTotal = s.homeNum + s.awayNum;
                const homePct = rawTotal > 0 ? Math.round((s.homeNum / rawTotal) * 100) : 0;
                const awayPct = rawTotal > 0 ? 100 - homePct : 0;
                return (
                  <div key={s.key} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-emerald-300 tabular-nums">{s.home}</span>
                      <span className="text-[11px] font-semibold text-slate-300">{s.label}</span>
                      <span className="text-sky-300 tabular-nums">{s.away}</span>
                    </div>
                    <div className="flex h-2 overflow-hidden rounded-full bg-white/10">
                      <div className="bg-emerald-500 transition-all" style={{ width: `${homePct}%` }} />
                      <div className="bg-sky-500 transition-all" style={{ width: `${awayPct}%` }} />
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </section>
      )}

      {tab === 'lineups' && (
        <div className="space-y-3">
          {summaryLoading ? (
            <div className="h-56 animate-pulse rounded-2xl bg-white/5" />
          ) : !hasLineups ? (
            <div className="rounded-2xl border border-white/10 bg-[#111827] p-8 text-center text-xs text-slate-400">
              {match.status === 'SCHEDULED'
                ? 'Las alineaciones confirmadas se publican minutos antes del inicio.'
                : 'Alineaciones aún no disponibles para este partido.'}
            </div>
          ) : (
            <>
              <TacticalPitch
                home={summary?.lineups.home ?? null}
                away={summary?.lineups.away ?? null}
                homeColor={match.homeTeam.badgeColor}
                awayColor={match.awayTeam.badgeColor}
              />
              {summary?.lineups.home && <LineupCard lineup={summary.lineups.home} />}
              {summary?.lineups.away && <LineupCard lineup={summary.lineups.away} />}
            </>
          )}
        </div>
      )}

      {tab === 'form' && (
        <div className="space-y-3">
          {summaryLoading ? (
            <div className="h-56 animate-pulse rounded-2xl bg-white/5" />
          ) : !hasRecentForm ? (
            <div className="rounded-2xl border border-white/10 bg-[#111827] p-8 text-center text-xs text-slate-400">
              La racha reciente de los últimos 5 partidos aún no está disponible para este encuentro.
            </div>
          ) : (
            <>
              {summary?.recentForm.home && (
                <RecentFormCard form={summary.recentForm.home} accent="text-emerald-300" />
              )}
              {summary?.recentForm.away && (
                <RecentFormCard form={summary.recentForm.away} accent="text-sky-300" />
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
