import { MatchItem } from '../api/client';

export interface BroadcastPlatform {
  id: string;
  name: string;
  url: string;
  tag: string;
  free?: boolean;
  tvDialPe?: string;
}

interface PlatformRule {
  keywords: string[];
  platform: BroadcastPlatform;
}

const PLATFORM_RULES: PlatformRule[] = [
  {
    keywords: ['liga 1 play', 'l1max', 'l1 max'],
    platform: {
      id: 'liga1play',
      name: 'Liga 1 Play',
      url: 'https://liga1play.com/',
      tag: 'Streaming',
      tvDialPe: 'L1MAX: DirecTV 604/1604 · Claro 10 · Best Cable 12',
    },
  },
  {
    keywords: ['disney'],
    platform: {
      id: 'disneyplus',
      name: 'Disney+ (ESPN)',
      url: 'https://www.disneyplus.com/es-pe/browse/espn',
      tag: 'Streaming',
      tvDialPe: 'ESPN: Movistar 504 · Claro 65 · DirecTV 621',
    },
  },
  {
    keywords: ['espn'],
    platform: {
      id: 'espn',
      name: 'ESPN Perú',
      url: 'https://www.espn.com.pe/futbol/',
      tag: 'TV / Web',
      tvDialPe: 'ESPN: Movistar 504 · Claro 65 · DirecTV 621',
    },
  },
  {
    keywords: ['dgo', 'dsports'],
    platform: {
      id: 'dgo',
      name: 'DGO (DSports)',
      url: 'https://www.directvgo.com/pe/',
      tag: 'Streaming',
      tvDialPe: 'DSports: DirecTV 610 / 1610 HD',
    },
  },
  {
    keywords: ['america'],
    platform: {
      id: 'americatv',
      name: 'América tvGO',
      url: 'https://tvgo.americatv.com.pe/',
      tag: 'Señal abierta',
      free: true,
      tvDialPe: 'América TV: Canal 4 (señal abierta)',
    },
  },
  {
    keywords: ['atv'],
    platform: {
      id: 'atv',
      name: 'ATV en vivo',
      url: 'https://www.atv.pe/envivo-atv',
      tag: 'Señal abierta',
      free: true,
      tvDialPe: 'ATV: Canal 9 (señal abierta)',
    },
  },
  {
    keywords: ['latina'],
    platform: {
      id: 'latina',
      name: 'Latina en vivo',
      url: 'https://www.latina.pe/tvenvivo',
      tag: 'Señal abierta',
      free: true,
      tvDialPe: 'Latina: Canal 2 (señal abierta)',
    },
  },
  {
    keywords: ['movistar'],
    platform: {
      id: 'movistar',
      name: 'Movistar TV App',
      url: 'https://www.movistartv.com.pe/',
      tag: 'TV / App',
      tvDialPe: 'Movistar Deportes: Movistar TV 3 / 703 HD',
    },
  },
  {
    keywords: ['apple tv', 'mls season pass', 'mls'],
    platform: {
      id: 'appletv',
      name: 'Apple TV (MLS)',
      url: 'https://tv.apple.com/channel/tvs.sbd.7000',
      tag: 'Streaming',
    },
  },
  {
    keywords: ['fanatiz'],
    platform: {
      id: 'fanatiz',
      name: 'Fanatiz',
      url: 'https://www.fanatiz.com/',
      tag: 'Streaming',
    },
  },
  {
    keywords: ['zapping'],
    platform: {
      id: 'zapping',
      name: 'Zapping Perú',
      url: 'https://www.zapping.com/pe',
      tag: 'Streaming',
    },
  },
  {
    keywords: ['max', 'tnt sports'],
    platform: {
      id: 'max',
      name: 'Max (TNT Sports)',
      url: 'https://www.max.com/pe/es',
      tag: 'Streaming',
    },
  },
  {
    keywords: ['win sports'],
    platform: {
      id: 'winsports',
      name: 'Win Sports Online',
      url: 'https://www.winsportsonline.com/',
      tag: 'Streaming',
    },
  },
  {
    keywords: ['vix', 'tudn'],
    platform: {
      id: 'vix',
      name: 'ViX',
      url: 'https://vix.com/',
      tag: 'Streaming',
    },
  },
  {
    keywords: ['claro sports'],
    platform: {
      id: 'clarosports',
      name: 'Claro Sports',
      url: 'https://www.youtube.com/@clarosports',
      tag: 'Gratis YouTube',
      free: true,
    },
  },
  {
    keywords: ['fox sports'],
    platform: {
      id: 'foxsports',
      name: 'Fox Sports',
      url: 'https://www.foxsports.com.mx/',
      tag: 'TV / Web',
    },
  },
];

function normalizeText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function resolveBroadcastPlatforms(channelPe: string): BroadcastPlatform[] {
  const hay = normalizeText(channelPe || '');
  const seen = new Set<string>();
  const matched: BroadcastPlatform[] = [];

  for (const rule of PLATFORM_RULES) {
    if (seen.has(rule.platform.id)) continue;
    // Evitar falso positivo de 'max' dentro de 'l1max'
    const hit = rule.keywords.some((kw) => {
      if (kw === 'max') {
        return /\bmax\b/.test(hay);
      }
      return hay.includes(kw);
    });
    if (hit) {
      seen.add(rule.platform.id);
      matched.push(rule.platform);
    }
  }

  // Priorizar opciones gratuitas / señal abierta primero
  return matched.sort((a, b) => Number(Boolean(b.free)) - Number(Boolean(a.free)));
}

export function extractTvDialsPe(platforms: BroadcastPlatform[]): string[] {
  const seen = new Set<string>();
  const dials: string[] = [];
  for (const p of platforms) {
    if (p.tvDialPe && !seen.has(p.tvDialPe)) {
      seen.add(p.tvDialPe);
      dials.push(p.tvDialPe);
    }
  }
  return dials;
}

export function buildYoutubeHighlightsUrl(
  homeName: string,
  awayName: string,
  leagueName: string
): string {
  const q = `${homeName} vs ${awayName} ${leagueName} resumen goles`;
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
}

function toGoogleCalDate(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function buildGoogleCalendarUrl(match: MatchItem): string {
  const start = new Date(match.kickoffAt);
  const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
  const title = `⚽ ${match.homeTeam.name} vs ${match.awayTeam.name} — ${match.league.name}`;
  const details = `Dónde verlo en Perú: ${match.broadcast.channelPe}\nAlertas en vivo en AlertaGol: https://alertagol.onrender.com/match/${match.id}`;
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${toGoogleCalDate(start)}/${toGoogleCalDate(end)}`,
    details,
  });
  if (match.venue) params.set('location', match.venue);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
