import { db } from '../db/adapter';
import { NormalizedTeam } from '../providers/types';

export type ExternalProviderName = 'ESPN' | 'API_FOOTBALL';

const cache = new Map<string, string>();

const TEAM_ALIASES: Record<string, string> = {
  internazionale: 'inter de milan',
  inter: 'inter de milan',
  'inter milan': 'inter de milan',
  'paris saint germain': 'psg',
  'paris saint-germain': 'psg',
  'paris sg': 'psg',
  'bayern munich': 'bayern munich',
  'bayern munchen': 'bayern munich',
  'atletico madrid': 'atletico de madrid',
  'club atletico de madrid': 'atletico de madrid',
  barcelona: 'fc barcelona',
  'man city': 'manchester city',
  'real madrid cf': 'real madrid',
  brazil: 'brasil',
  spain: 'espana',
  france: 'francia',
  peru: 'peru',
  'fbc melgar': 'fbc melgar',
  melgar: 'fbc melgar',
  'universitario de deportes': 'universitario',
  'sport boys association': 'sport boys',
  adt: 'adt tarma',
  'asociacion deportiva tarma': 'adt tarma',
  'deportivo adt': 'adt tarma',
  'club alianza lima': 'alianza lima',
  'club sporting cristal': 'sporting cristal',
  'liga de quito': 'ldu quito',
  'ldu de quito': 'ldu quito',
  'nacional montevideo': 'nacional',
  'club nacional de football': 'nacional',
  'ca river plate': 'river plate',
  'club atletico river plate': 'river plate',
  'club atletico boca juniors': 'boca juniors',
  'ad tarma': 'adt tarma',
  'bayer 04 leverkusen': 'bayer leverkusen',
  'inter miami cf': 'inter miami',
  'los angeles galaxy': 'la galaxy',
  america: 'club america',
  'club america': 'club america',
  chivas: 'guadalajara',
  'chivas guadalajara': 'guadalajara',
  milan: 'ac milan',
  'ac milan': 'ac milan',
  racing: 'racing club',
  'racing club': 'racing club',
  'colo colo': 'colo colo',
  'al hilal': 'al hilal',
  'al nassr': 'al nassr',
  'sao paulo': 'sao paulo',
};

export function normalizeSearchText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeTeamName(raw: string): string {
  const base = normalizeSearchText(raw);

  if (TEAM_ALIASES[base]) return TEAM_ALIASES[base];

  const stripped = base
    .replace(/\b(fc|cf|cd|sc|ac|ca|cs|de deportes|association|club|deportivo|football)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (TEAM_ALIASES[stripped]) return TEAM_ALIASES[stripped];
  return stripped || base;
}

export function sanitizeBadgeColor(raw?: string | null): string {
  if (!raw) return '#334155';
  const cleaned = raw.trim().replace(/^#/, '').toLowerCase();
  if (!/^[0-9a-f]{6}$/.test(cleaned)) return '#334155';
  // Evitar blanco puro / colores demasiado claros sobre texto blanco
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
  if (luminance > 210) return '#334155';
  return `#${cleaned}`;
}

export function clearTeamResolverCache(): void {
  cache.clear();
}

export async function resolveOrUpsertTeam(
  provider: ExternalProviderName,
  leagueId: string,
  team: NormalizedTeam
): Promise<string> {
  const cacheKey = `${provider}:${team.externalId}`;
  const cachedId = cache.get(cacheKey);
  if (cachedId) return cachedId;

  const isEspn = provider === 'ESPN';
  const extColumn = isEspn ? 'external_espn_id' : 'external_api_football_id';
  const extValue = isEspn ? String(team.externalId) : Number(team.externalId);

  // 1. Buscar por ID externo
  const byExternal = await db.queryOne<{ id: string; logo_url: string | null }>(
    `SELECT id, logo_url FROM teams WHERE ${extColumn} = $1`,
    [extValue]
  );

  if (byExternal) {
    if (team.logoUrl && !byExternal.logo_url) {
      await db.execute('UPDATE teams SET logo_url = $1 WHERE id = $2', [team.logoUrl, byExternal.id]);
    }
    cache.set(cacheKey, byExternal.id);
    return byExternal.id;
  }

  // 2. Buscar coincidencia por nombre normalizado (enlaza con equipos sembrados)
  const targetNorm = normalizeTeamName(team.name);
  const existingTeams = await db.query<{
    id: string;
    name: string;
    logo_url: string | null;
    external_espn_id: string | null;
    external_api_football_id: number | null;
  }>('SELECT id, name, logo_url, external_espn_id, external_api_football_id FROM teams');

  const matched = existingTeams.find((row) => normalizeTeamName(row.name) === targetNorm);

  if (matched) {
    await db.execute(
      `UPDATE teams
       SET ${extColumn} = $1,
           logo_url = COALESCE($2, logo_url)
       WHERE id = $3`,
      [extValue, team.logoUrl || null, matched.id]
    );
    cache.set(cacheKey, matched.id);
    return matched.id;
  }

  // 3. Crear equipo nuevo con ID estable por proveedor
  const newId = `team-${provider.toLowerCase()}-${team.externalId}`;
  const shortName = (team.shortName || team.name.slice(0, 3)).toUpperCase().slice(0, 4);
  const badgeColor = sanitizeBadgeColor(team.badgeColor);

  await db.execute(
    `INSERT INTO teams (
      id, name, short_name, badge_color, logo_url, league_id, external_espn_id, external_api_football_id
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (id) DO NOTHING`,
    [
      newId,
      team.name,
      shortName,
      badgeColor,
      team.logoUrl || null,
      leagueId,
      isEspn ? String(team.externalId) : null,
      isEspn ? null : Number(team.externalId),
    ]
  );

  cache.set(cacheKey, newId);
  return newId;
}
