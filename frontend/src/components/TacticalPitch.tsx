import { useMemo, useState } from 'react';
import { LineupPlayer, TeamLineup } from '../api/client';

function positionDepth(posRaw: string): number {
  const p = posRaw.toUpperCase();
  if (p === 'G' || p === 'GK') return 0;
  if (p.includes('SW') || p.includes('CD') || p.includes('CB') || p === 'LB' || p === 'RB' || p === 'D') {
    return 1;
  }
  if (p.includes('DM') || p.includes('CDM')) return 2;
  if (p.includes('AM') || p.includes('CAM') || p === 'LW' || p === 'RW') return 4;
  if (p.includes('CF') || p === 'F' || p === 'ST') return 5;
  return 3;
}

function positionLane(posRaw: string): number {
  const p = posRaw.toUpperCase();
  if (p === 'LB' || p === 'LWB' || p === 'LM' || p === 'LW') return -2;
  if (p.endsWith('-L')) return -1;
  if (p === 'RB' || p === 'RWB' || p === 'RM' || p === 'RW') return 2;
  if (p.endsWith('-R')) return 1;
  return 0;
}

function buildRows(lineup: TeamLineup): LineupPlayer[][] {
  const starters = [...lineup.starters];
  if (starters.length === 0) return [];

  const gkIndex = starters.findIndex((p) => positionDepth(p.position) === 0);
  const gk = gkIndex >= 0 ? starters.splice(gkIndex, 1)[0] : starters.shift()!;

  const parsedFormation = (lineup.formation || '')
    .split('-')
    .map((n) => parseInt(n.trim(), 10))
    .filter((n) => Number.isFinite(n) && n > 0);

  const outfieldSum = parsedFormation.reduce((a, b) => a + b, 0);

  const rows: LineupPlayer[][] = [[gk]];

  if (parsedFormation.length > 0 && outfieldSum === starters.length) {
    const sortedOutfield = starters.sort((a, b) => {
      const da = positionDepth(a.position);
      const db = positionDepth(b.position);
      if (da !== db) return da - db;
      return (a.formationPlace ?? 99) - (b.formationPlace ?? 99);
    });

    let cursor = 0;
    for (const count of parsedFormation) {
      const row = sortedOutfield
        .slice(cursor, cursor + count)
        .sort((a, b) => positionLane(a.position) - positionLane(b.position));
      rows.push(row);
      cursor += count;
    }
    return rows;
  }

  // Fallback agrupando por profundidad de línea
  const buckets = new Map<number, LineupPlayer[]>();
  for (const p of starters) {
    const d = positionDepth(p.position);
    if (!buckets.has(d)) buckets.set(d, []);
    buckets.get(d)!.push(p);
  }
  const depths = Array.from(buckets.keys()).sort((a, b) => a - b);
  for (const d of depths) {
    rows.push(
      buckets.get(d)!.sort((a, b) => positionLane(a.position) - positionLane(b.position))
    );
  }
  return rows;
}

export function TacticalPitch({
  home,
  away,
  homeColor = '#10b981',
  awayColor = '#0ea5e9',
}: {
  home: TeamLineup | null;
  away: TeamLineup | null;
  homeColor?: string;
  awayColor?: string;
}) {
  const [side, setSide] = useState<'home' | 'away'>(home ? 'home' : 'away');
  const active = side === 'home' ? home || away : away || home;
  const activeColor = side === 'home' && home ? homeColor : awayColor;

  const rows = useMemo(() => (active ? buildRows(active) : []), [active]);
  if (!active || rows.length === 0) return null;

  return (
    <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#0d1f18] p-3.5 space-y-3">
      {/* Selector local / visita */}
      <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-black/30 p-1">
        {home && (
          <button
            type="button"
            onClick={() => setSide('home')}
            className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-bold transition ${
              side === 'home' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <span className="truncate">{home.teamName}</span>
            {home.formation && (
              <span className="shrink-0 opacity-80 text-[10px]">{home.formation}</span>
            )}
          </button>
        )}
        {away && (
          <button
            type="button"
            onClick={() => setSide('away')}
            className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-bold transition ${
              side === 'away' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <span className="truncate">{away.teamName}</span>
            {away.formation && (
              <span className="shrink-0 opacity-80 text-[10px]">{away.formation}</span>
            )}
          </button>
        )}
      </div>

      {/* Cancha vertical */}
      <div className="relative overflow-hidden rounded-xl border border-emerald-400/25 bg-gradient-to-b from-[#0f3827] via-[#134630] to-[#0f3827] px-2 py-4">
        {/* Líneas de la cancha */}
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
          viewBox="0 0 100 140"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <rect x="2" y="2" width="96" height="136" fill="none" stroke="#a7f3d0" strokeWidth="0.6" />
          <line x1="2" y1="70" x2="98" y2="70" stroke="#a7f3d0" strokeWidth="0.6" />
          <circle cx="50" cy="70" r="13" fill="none" stroke="#a7f3d0" strokeWidth="0.6" />
          <circle cx="50" cy="70" r="1" fill="#a7f3d0" />
          <rect x="24" y="2" width="52" height="18" fill="none" stroke="#a7f3d0" strokeWidth="0.6" />
          <rect x="36" y="2" width="28" height="7" fill="none" stroke="#a7f3d0" strokeWidth="0.6" />
          <rect x="24" y="120" width="52" height="18" fill="none" stroke="#a7f3d0" strokeWidth="0.6" />
          <rect x="36" y="131" width="28" height="7" fill="none" stroke="#a7f3d0" strokeWidth="0.6" />
        </svg>

        {/* Filas tácticas (delanteros arriba, arquero abajo) */}
        <div className="relative z-10 flex min-h-[340px] flex-col-reverse justify-between gap-4">
          {rows.map((row, rIdx) => (
            <div key={rIdx} className="flex items-start justify-around gap-1">
              {row.map((p) => {
                const surname = (p.shortName || p.name).split(' ').slice(-1)[0];
                return (
                  <div
                    key={`${p.jersey}-${p.name}`}
                    className="flex w-[64px] flex-col items-center text-center"
                  >
                    <div className="relative">
                      <div
                        className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-white/85 text-xs font-extrabold text-white shadow-lg"
                        style={{ backgroundColor: rIdx === 0 ? '#d97706' : activeColor }}
                      >
                        {p.jersey}
                      </div>

                      {p.goals > 0 && (
                        <span
                          className="absolute -right-2 -top-1.5 rounded-full bg-slate-950/90 px-1 text-[10px] leading-tight shadow"
                          title={`${p.goals} gol(es)`}
                        >
                          ⚽{p.goals > 1 ? p.goals : ''}
                        </span>
                      )}
                      {p.redCards > 0 ? (
                        <span
                          className="absolute -left-1.5 -top-1 text-[10px] leading-none"
                          title="Tarjeta roja"
                        >
                          🟥
                        </span>
                      ) : p.yellowCards > 0 ? (
                        <span
                          className="absolute -left-1.5 -top-1 text-[10px] leading-none"
                          title="Tarjeta amarilla"
                        >
                          🟨
                        </span>
                      ) : null}
                      {p.assists > 0 && (
                        <span
                          className="absolute -right-2 -bottom-1 rounded-full bg-slate-950/90 px-0.5 text-[9px] leading-tight"
                          title={`${p.assists} asistencia(s)`}
                        >
                          👟
                        </span>
                      )}
                      {p.subbedOut && (
                        <span
                          className="absolute -left-1.5 -bottom-1 rounded-full bg-rose-600 px-1 text-[9px] font-bold text-white leading-tight"
                          title="Sustituido"
                        >
                          ↓
                        </span>
                      )}
                    </div>

                    <span className="mt-1 max-w-full truncate rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {surname}
                    </span>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
