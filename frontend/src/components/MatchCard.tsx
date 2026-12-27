import React, { useState } from 'react';
import { Star, Tv } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { MatchItem } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useLive } from '../context/LiveContext';

export function TeamBadge({
  name,
  shortName,
  color,
  logoUrl,
}: {
  name: string;
  shortName: string;
  color: string;
  logoUrl?: string | null;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  if (logoUrl && !imgFailed) {
    return (
      <div
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 p-1.5 border border-white/10"
        title={name}
      >
        <img
          src={logoUrl}
          alt={name}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-contain"
          loading="lazy"
        />
      </div>
    );
  }

  return (
    <div
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[11px] font-extrabold text-white shadow-inner border border-white/15"
      style={{ backgroundColor: color }}
      title={name}
    >
      {shortName.slice(0, 3)}
    </div>
  );
}

export function formatKickoff(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const isToday =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  const timeStr = date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  if (isToday) return timeStr;

  const dayStr = date.toLocaleDateString(undefined, { day: '2-digit', month: 'short' });
  return `${dayStr} • ${timeStr}`;
}

export function MatchCard({
  match,
  compact = false,
  onChanged,
}: {
  match: MatchItem;
  compact?: boolean;
  onChanged?: () => void;
}) {
  const navigate = useNavigate();
  const { user, followedMatchIds, toggleFollowMatch } = useAuth();
  const { lastUpdatedMatchId } = useLive();

  const isFollowed = followedMatchIds.has(match.id) || match.isFollowed;
  const isLive = match.status === 'LIVE';
  const isHalf = match.status === 'HALFTIME';
  const isFinished = match.status === 'FINISHED';
  const flash = lastUpdatedMatchId === match.id;
  const liveLabel = match.displayClock || (match.minute ? `${match.minute}'` : 'EN VIVO');

  const handleFollow = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user) {
      navigate('/auth');
      return;
    }
    await toggleFollowMatch(match.id);
    onChanged?.();
  };

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={() => navigate(`/match/${match.id}`)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') navigate(`/match/${match.id}`);
      }}
      className={`group rounded-2xl border bg-[#111827]/90 p-3.5 transition hover:border-emerald-500/40 hover:bg-[#141d2f] cursor-pointer ${
        flash ? 'border-emerald-400 animate-goal-flash' : 'border-white/10'
      }`}
    >
      {/* Cabecera: Liga (si no es compacto) + Estado + Estrella */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {!compact ? (
            <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {match.league.name}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 truncate text-[11px] text-slate-400">
              <Tv className="h-3.5 w-3.5 shrink-0 text-emerald-400/80" />
              <span className="truncate">{match.broadcast.channelPe}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isLive && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold text-rose-400 border border-rose-500/30">
              <span className="h-1.5 w-1.5 rounded-full bg-rose-400 animate-pulse" />
              {liveLabel}
            </span>
          )}
          {isHalf && (
            <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-300 border border-amber-500/30">
              MT
            </span>
          )}
          {isFinished && (
            <span className="rounded-full bg-slate-700/60 px-2.5 py-0.5 text-[11px] font-semibold text-slate-300">
              FINAL
            </span>
          )}
          {match.status === 'POSTPONED' && (
            <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-300 border border-amber-500/30">
              SUSP.
            </span>
          )}
          {match.status === 'SCHEDULED' && (
            <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300 border border-emerald-500/20">
              {formatKickoff(match.kickoffAt)}
            </span>
          )}

          <button
            type="button"
            onClick={handleFollow}
            className={`rounded-lg p-1.5 transition ${
              isFollowed
                ? 'bg-amber-400/20 text-amber-300'
                : 'bg-white/5 text-slate-400 hover:bg-white/10 hover:text-amber-200'
            }`}
            title={isFollowed ? 'Dejar de seguir partido' : 'Seguir este partido'}
            aria-label={isFollowed ? 'Dejar de seguir partido' : 'Seguir este partido'}
          >
            <Star className={`h-4 w-4 ${isFollowed ? 'fill-amber-300' : ''}`} />
          </button>
        </div>
      </div>

      {/* Equipos y Marcador */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 sm:gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
          <TeamBadge
            name={match.homeTeam.name}
            shortName={match.homeTeam.shortName}
            color={match.homeTeam.badgeColor}
            logoUrl={match.homeTeam.logoUrl}
          />
          <span className="truncate text-xs sm:text-sm font-bold text-white">{match.homeTeam.name}</span>
        </div>

        <div className="flex flex-col items-center px-1 sm:px-2">
          {match.status === 'SCHEDULED' || match.status === 'POSTPONED' ? (
            <span className="rounded-lg bg-white/5 px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-bold text-slate-300">
              {match.status === 'POSTPONED' ? 'POST.' : 'VS'}
            </span>
          ) : (
            <div className="font-display flex items-center gap-1 sm:gap-1.5 text-xl sm:text-2xl font-extrabold tracking-tight text-white tabular-nums">
              <span>{match.homeScore}</span>
              <span className="text-slate-500 text-base sm:text-lg">-</span>
              <span>{match.awayScore}</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-1.5 sm:gap-2.5 min-w-0">
          <span className="truncate text-right text-xs sm:text-sm font-bold text-white">{match.awayTeam.name}</span>
          <TeamBadge
            name={match.awayTeam.name}
            shortName={match.awayTeam.shortName}
            color={match.awayTeam.badgeColor}
            logoUrl={match.awayTeam.logoUrl}
          />
        </div>
      </div>

      {!compact && (
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/5 pt-2.5 text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5 truncate">
            <Tv className="h-3.5 w-3.5 shrink-0 text-emerald-400/80" />
            <span className="truncate">{match.broadcast.channelPe}</span>
          </span>
          {match.provider === 'SIMULATOR' && (
            <span className="shrink-0 rounded-md bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-300">
              DEMO
            </span>
          )}
        </div>
      )}
      {compact && match.provider === 'SIMULATOR' && (
        <div className="mt-2 flex justify-end">
          <span className="rounded-md bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-300">
            DEMO
          </span>
        </div>
      )}
    </article>
  );
}
