import { useEffect, useState } from 'react';
import { BellRing, Check, ExternalLink, Search, Send, Star } from 'lucide-react';
import { api, Team } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { usePushNotifications } from '../hooks/usePushNotifications';
import { TeamBadge } from './MatchCard';

const POPULAR_IDS = [
  'team-alianza',
  'team-universitario',
  'team-cristal',
  'team-peru',
  'team-real-madrid',
  'team-barcelona',
  'team-man-city',
  'team-liverpool',
  'team-argentina',
  'team-river',
  'team-boca',
  'team-flamengo',
];

export function OnboardingModal() {
  const { user, channels, favoriteTeamIds, toggleFavoriteTeam, completeOnboarding, refreshMe } =
    useAuth();
  const push = usePushNotifications();
  const isPushActive = push.subscribed && channels.pushDevicesCount > 0;
  const [step, setStep] = useState<1 | 2>(1);
  const [teams, setTeams] = useState<Team[]>([]);
  const [query, setQuery] = useState('');
  const [msg, setMsg] = useState('');
  const [tgBusy, setTgBusy] = useState(false);

  useEffect(() => {
    if (!user || user.onboardingCompleted) return;
    api.getTeams(query.trim() || undefined).then((res) => setTeams(res.teams)).catch(() => {});
  }, [user, query]);

  if (!user || user.onboardingCompleted) return null;

  const displayedTeams = query.trim()
    ? teams.slice(0, 12)
    : teams.filter((t) => POPULAR_IDS.includes(t.id));

  const finish = async () => {
    await completeOnboarding();
  };

  const handleLinkTelegram = async () => {
    setTgBusy(true);
    try {
      const data = await api.createTelegramLinkToken();
      if (data.deepLink) {
        window.open(data.deepLink, '_blank', 'noopener,noreferrer');
        setMsg(`Se abrió @${data.botUsername}. Pulsa "Iniciar" en Telegram para vincular tu cuenta.`);
      } else {
        setMsg(`Envía el comando ${data.command} al bot de Telegram.`);
      }
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'No se pudo generar el enlace de Telegram.');
    } finally {
      setTgBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-3 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl border border-emerald-500/30 bg-[#0f172a] p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
              Paso {step} de 2
            </div>
            <h2 className="font-display text-xl font-extrabold text-white">
              {step === 1 ? 'Elige tus equipos favoritos' : 'Activa tus alertas al instante'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => void finish()}
            className="text-xs font-semibold text-slate-400 hover:text-white"
          >
            Omitir
          </button>
        </div>

        {step === 1 ? (
          <div className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar equipo..."
                className="w-full rounded-xl border border-white/10 bg-[#090d16] py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>

            <div className="grid max-h-60 grid-cols-2 gap-2 overflow-y-auto pr-1">
              {displayedTeams.map((team) => {
                const active = favoriteTeamIds.has(team.id);
                return (
                  <button
                    key={team.id}
                    type="button"
                    onClick={() => void toggleFavoriteTeam(team.id)}
                    className={`flex items-center gap-2 rounded-xl border p-2 text-left transition ${
                      active
                        ? 'border-emerald-400 bg-emerald-500/20'
                        : 'border-white/10 bg-white/[0.03] hover:bg-white/10'
                    }`}
                  >
                    <TeamBadge
                      name={team.name}
                      shortName={team.shortName}
                      color={team.badgeColor}
                      logoUrl={team.logoUrl}
                    />
                    <span className="flex-1 truncate text-xs font-bold text-white">{team.name}</span>
                    {active ? (
                      <Check className="h-4 w-4 shrink-0 text-emerald-300" />
                    ) : (
                      <Star className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setStep(2)}
              className="w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
            >
              Continuar ({favoriteTeamIds.size} seleccionado{favoriteTeamIds.size === 1 ? '' : 's'})
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-xs text-slate-300 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <BellRing className="h-5 w-5 text-emerald-400" />
                Doble canal en tu celular
              </div>
              <p>
                Recibe goles, tarjetas rojas, VAR y recordatorios 30 min antes por Web Push y/o Telegram.
              </p>
            </div>

            {push.supported && !isPushActive && (
              <button
                type="button"
                disabled={push.busy}
                onClick={async () => {
                  try {
                    await push.subscribe();
                    await refreshMe();
                    setMsg('✅ ¡Web Push activado en este dispositivo!');
                  } catch (err) {
                    setMsg(err instanceof Error ? err.message : 'No se pudo activar Push.');
                  }
                }}
                className="w-full rounded-xl border border-emerald-500/40 bg-emerald-500/15 py-2.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
              >
                {push.busy ? 'Activando...' : 'Activar alertas Web Push ahora'}
              </button>
            )}

            {!user.telegramLinked && (
              <button
                type="button"
                disabled={tgBusy}
                onClick={() => void handleLinkTelegram()}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/15 py-2.5 text-xs font-bold text-sky-200 hover:bg-sky-500/25"
              >
                <Send className="h-3.5 w-3.5" />
                {tgBusy ? 'Generando enlace...' : 'Vincular Telegram (@AlertaGolAppBot)'}
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
            )}

            {msg && <div className="text-center text-xs font-semibold text-emerald-300">{msg}</div>}

            <button
              type="button"
              onClick={() => void finish()}
              className="w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
            >
              Empezar a usar AlertaGol
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
