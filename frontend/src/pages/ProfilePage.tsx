import { useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  LogOut,
  Send,
  Smartphone,
  Unlink,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { AlertPreferences, api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { usePushNotifications } from '../hooks/usePushNotifications';

const EVENT_TOGGLES: Array<{ key: keyof AlertPreferences; label: string; emoji: string }> = [
  { key: 'notifyGoal', label: 'Goles', emoji: '⚽' },
  { key: 'notifyKickoff', label: 'Inicio del partido', emoji: '🟢' },
  { key: 'notifyRedCard', label: 'Tarjetas rojas', emoji: '🟥' },
  { key: 'notifyHalftime', label: 'Medio tiempo', emoji: '⏸️' },
  { key: 'notifyFulltime', label: 'Final del partido', emoji: '🏁' },
];

export function ProfilePage() {
  const { user, preferences, channels, updatePreferences, logout, refreshMe } = useAuth();
  const push = usePushNotifications();

  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [tgLink, setTgLink] = useState<{
    token: string;
    deepLink: string | null;
    command: string;
    configured: boolean;
    botUsername: string;
  } | null>(null);

  if (!user || !preferences) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#111827] p-8 text-center">
        <h1 className="font-display text-xl font-extrabold text-white">Tu Perfil</h1>
        <p className="mt-1.5 text-sm text-slate-400">
          Inicia sesión para configurar tus canales de notificación.
        </p>
        <Link
          to="/auth"
          className="mt-5 inline-flex rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950"
        >
          Iniciar sesión
        </Link>
      </div>
    );
  }

  const showStatus = (msg: string) => {
    setErrorMsg('');
    setStatusMsg(msg);
  };
  const showError = (msg: string) => {
    setStatusMsg('');
    setErrorMsg(msg);
  };

  const handleTogglePush = async () => {
    try {
      if (push.subscribed) {
        await push.unsubscribe();
        await refreshMe();
        showStatus('Notificaciones Push desactivadas en este dispositivo.');
      } else {
        await push.subscribe();
        await refreshMe();
        showStatus('¡Notificaciones Web Push activadas en este dispositivo!');
      }
    } catch (err) {
      showError(err instanceof Error ? err.message : 'No se pudo activar Push.');
    }
  };

  const handleTestPush = async () => {
    try {
      const res = await api.testPush();
      if (res.ok) showStatus(`Notificación de prueba enviada (${res.sent} dispositivo/s).`);
      else showError('Primero activa Web Push en este dispositivo.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error enviando prueba Push.');
    }
  };

  const handleGenerateTelegram = async () => {
    try {
      const data = await api.createTelegramLinkToken();
      setTgLink(data);
      if (data.configured) showStatus('Código listo. Ábrelo en Telegram para vincular en 1 clic.');
      else showStatus('Código generado. Agrega TELEGRAM_BOT_TOKEN en .env para activar el bot.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error generando código de Telegram.');
    }
  };

  const handleTestTelegram = async () => {
    try {
      const res = await api.testTelegram();
      if (res.ok) showStatus('Mensaje de prueba enviado a tu Telegram.');
      else showError('No se pudo enviar el mensaje de prueba.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Error enviando prueba a Telegram.');
    }
  };

  const handleUnlinkTelegram = async () => {
    await api.unlinkTelegram();
    setTgLink(null);
    await refreshMe();
    showStatus('Cuenta de Telegram desvinculada.');
  };

  return (
    <div className="space-y-4">
      {/* Cabecera usuario */}
      <section className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#111827] p-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="font-display truncate text-lg font-extrabold text-white">
              {user.displayName}
            </h1>
            {user.role === 'ADMIN' && (
              <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                ADMIN
              </span>
            )}
          </div>
          <p className="truncate text-xs text-slate-400">{user.email}</p>
        </div>

        <button
          type="button"
          onClick={logout}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-rose-500/15 hover:text-rose-300"
        >
          <LogOut className="h-4 w-4" />
          Salir
        </button>
      </section>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-semibold text-emerald-200">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Canal 1: Web Push (PWA) */}
      <section className="rounded-2xl border border-white/10 bg-[#111827] p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Web Push (App instalada)</h2>
              <p className="text-[11px] text-slate-400">
                {push.subscribed
                  ? 'Activo en este navegador/celular'
                  : `${channels.pushDevicesCount} dispositivo(s) registrado(s)`}
              </p>
            </div>
          </div>
          {push.subscribed && (
            <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
          )}
        </div>

        {!push.supported ? (
          <p className="text-xs text-amber-300">
            Este navegador no soporta Web Push directo. Puedes usar el canal de Telegram abajo.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={push.busy}
              onClick={handleTogglePush}
              className={`flex-1 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                push.subscribed
                  ? 'border border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                  : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
              }`}
            >
              {push.busy ? 'Procesando...' : push.subscribed ? 'Desactivar Push' : 'Activar alertas Push'}
            </button>
            {push.subscribed && (
              <button
                type="button"
                onClick={handleTestPush}
                className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25"
              >
                Probar Push
              </button>
            )}
            {push.canInstall && (
              <button
                type="button"
                onClick={() => void push.promptInstall()}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
              >
                <Download className="h-4 w-4 text-emerald-400" />
                Instalar AlertaGol en mi celular
              </button>
            )}
          </div>
        )}
      </section>

      {/* Canal 2: Bot de Telegram */}
      <section className="rounded-2xl border border-white/10 bg-[#111827] p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300">
              <Send className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Bot de Telegram (1 clic)</h2>
              <p className="text-[11px] text-slate-400">
                {user.telegramLinked
                  ? `Vinculado${user.telegramUsername ? ` como @${user.telegramUsername}` : ''}`
                  : channels.telegramConfigured
                  ? 'Listo para vincular'
                  : 'Listo — pega TELEGRAM_BOT_TOKEN en .env'}
              </p>
            </div>
          </div>
          {user.telegramLinked && <CheckCircle2 className="h-5 w-5 text-sky-400 shrink-0" />}
        </div>

        {user.telegramLinked ? (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleTestTelegram}
              className="flex-1 rounded-xl bg-sky-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-sky-400"
            >
              Enviar prueba a Telegram
            </button>
            <button
              type="button"
              onClick={handleUnlinkTelegram}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-xs font-semibold text-slate-300 hover:bg-rose-500/15 hover:text-rose-300"
            >
              <Unlink className="h-3.5 w-3.5" />
              Desvincular
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleGenerateTelegram}
              className="w-full rounded-xl bg-sky-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-sky-400"
            >
              Generar enlace de vinculación
            </button>

            {tgLink && (
              <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <code className="rounded-lg bg-black/30 px-2.5 py-1 text-xs font-bold text-sky-200">
                    {tgLink.command}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(tgLink.command);
                      showStatus('Comando copiado al portapapeles.');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white"
                  >
                    <Copy className="h-3.5 w-3.5" /> Copiar
                  </button>
                </div>

                {tgLink.deepLink ? (
                  <a
                    href={tgLink.deepLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-sky-500 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400"
                  >
                    Abrir @{tgLink.botUsername} en Telegram
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  <p className="text-[11px] text-sky-100/80">
                    Envía ese comando a tu bot en Telegram. Cuando crees tu bot en{' '}
                    <b>@BotFather</b>, pega <code>TELEGRAM_BOT_TOKEN</code> y{' '}
                    <code>TELEGRAM_BOT_USERNAME</code> en el archivo <code>.env</code>.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Preferencias de eventos */}
      <section className="rounded-2xl border border-white/10 bg-[#111827] p-4 space-y-3">
        <div className="flex items-center gap-2">
          <BellRing className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-bold text-white">Qué eventos quiero recibir</h2>
        </div>

        <div className="divide-y divide-white/5">
          {EVENT_TOGGLES.map((item) => {
            const enabled = Boolean(preferences[item.key]);
            return (
              <div key={item.key} className="flex items-center justify-between py-2.5">
                <span className="flex items-center gap-2 text-sm text-slate-200">
                  <span>{item.emoji}</span>
                  <span>{item.label}</span>
                </span>
                <button
                  type="button"
                  onClick={() => void updatePreferences({ [item.key]: !enabled })}
                  className={`relative h-6 w-11 rounded-full transition ${
                    enabled ? 'bg-emerald-500' : 'bg-slate-700'
                  }`}
                  role="switch"
                  aria-checked={enabled}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${
                      enabled ? 'left-[22px]' : 'left-0.5'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
