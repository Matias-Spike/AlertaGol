import { useState } from 'react';
import { ChevronDown, ChevronUp, Table2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { MatchItem } from '../api/client';
import { MatchCard } from './MatchCard';

const NO_STANDINGS_IDS = new Set([
  'fifa.friendly',
  'esp.copa_del_rey',
  'eng.fa',
  'concacaf.champions',
]);

interface LeagueGroup {
  leagueId: string;
  leagueName: string;
  channelPe: string;
  hasStandings: boolean;
  matches: MatchItem[];
}

export function LeagueMatchGroups({
  matches,
  onChanged,
}: {
  matches: MatchItem[];
  onChanged?: () => void;
}) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const groupMap = new Map<string, LeagueGroup>();
  for (const m of matches) {
    const existing = groupMap.get(m.league.id);
    if (existing) {
      existing.matches.push(m);
    } else {
      groupMap.set(m.league.id, {
        leagueId: m.league.id,
        leagueName: m.league.name,
        channelPe: m.broadcast.channelPe,
        hasStandings: m.league.hasStandings ?? !NO_STANDINGS_IDS.has(m.league.id),
        matches: [m],
      });
    }
  }
  const groups = Array.from(groupMap.values());

  const toggle = (leagueId: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(leagueId)) next.delete(leagueId);
      else next.add(leagueId);
      return next;
    });
  };

  return (
    <div className="space-y-4">
      {groups.map((group) => {
        const isCollapsed = collapsed.has(group.leagueId);
        return (
          <section key={group.leagueId} className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2">
              <button
                type="button"
                onClick={() => toggle(group.leagueId)}
                className="flex flex-1 items-center gap-2 text-left min-w-0"
              >
                <span className="truncate text-xs font-extrabold uppercase tracking-wider text-white">
                  {group.leagueName}
                </span>
                <span className="shrink-0 rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
                  {group.matches.length}
                </span>
                {isCollapsed ? (
                  <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                ) : (
                  <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
                )}
              </button>

              {group.hasStandings && (
                <Link
                  to={`/standings?league=${encodeURIComponent(group.leagueId)}`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-bold text-emerald-300 hover:bg-emerald-500/20"
                >
                  <Table2 className="h-3 w-3" />
                  Tabla
                </Link>
              )}
            </div>

            {!isCollapsed && (
              <div className="space-y-2.5">
                {group.matches.map((match) => (
                  <MatchCard key={match.id} match={match} compact onChanged={onChanged} />
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
