import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck, Send, Smartphone } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { api, NotificationItem } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useLive } from '../context/LiveContext';

function formatRelative(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Hace unos seg';
  if (diffSec < 3600) return `Hace ${Math.floor(diffSec / 60)} min`;
  if (diffSec < 86400) return `Hace ${Math.floor(diffSec / 3600)} h`;
  return new Date(iso).toLocaleDateString('es-PE', { day: '2-digit', month: 'short' });
}

export function AlertsPage() {
  const { user, channels, setUnreadCount } = useAuth();
  const { liveVersion } = useLive();
  const navigate = useNavigate();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const res = await api.getNotifications();
      setItems(res.notifications);
      setUnreadCount(res.unreadCount);
    } finally {
      setLoading(false);
    }
  }, [user, setUnreadCount]);

  useEffect(() => {
    void load();
  }, [load, liveVersion]);

  const handleMarkAll = async () => {
    await api.markAllRead();
    setItems((prev) => prev.map((n) => ({ ...n, readAt: n.readAt || new Date().toISOString() })));
    setUnreadCount(0);
  };

  if (!user) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#111827] p-8 text-center">
        <Bell className="mx-auto h-10 w-10 text-emerald-400" />
        <h1 className="font-display mt-3 text-xl font-extrabold text-white">Tus Alertas</h1>
        <p className="mt-1.5 text-sm text-slate-400">
          Inicia sesión para ver tu historial de goles y activar notificaciones Push y Telegram.
        </p>
        <Link
          to="/auth"
          className="mt-5 inline-flex rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
        >
          Iniciar sesión
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-2">
        <div>
          <h1 className="font-display flex items-center gap-2 text-2xl font-extrabold text-white">
            <Bell className="h-6 w-6 text-emerald-400" />
            Alertas
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">Historial instantáneo de tus partidos seguidos.</p>
        </div>

        {items.some((n) => !n.readAt) && (
          <button
            type="button"
            onClick={handleMarkAll}
            className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
          >
            <CheckCheck className="h-3.5 w-3.5 text-emerald-400" />
            Marcar leídas
          </button>
        )}
      </div>

      {/* Banner de canales */}
      {(!user.telegramLinked || channels.pushDevicesCount === 0) && (
        <Link
          to="/profile"
          className="block rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 transition hover:border-amber-400/50"
        >
          <div className="text-xs font-bold text-amber-200">Activa las alertas en tu celular</div>
          <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-amber-100/80">
            {channels.pushDevicesCount === 0 && (
              <span className="inline-flex items-center gap-1">
                <Smartphone className="h-3.5 w-3.5" /> Activar Web Push (PWA)
              </span>
            )}
            {!user.telegramLinked && (
              <span className="inline-flex items-center gap-1">
                <Send className="h-3.5 w-3.5" /> Vincular Telegram en 1 clic
              </span>
            )}
          </div>
        </Link>
      )}

      {loading ? (
        <div className="space-y-2.5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-white/5" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-8 text-center">
          <p className="text-sm font-semibold text-slate-200">Todavía no tienes alertas</p>
          <p className="mt-1 text-xs text-slate-400">
            Elige tus equipos favoritos o toca la ⭐ en un partido para recibir goles, rojas y recordatorios al instante.
          </p>
          <Link
            to="/favorites"
            className="mt-4 inline-flex rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
          >
            Elegir equipos favoritos
          </Link>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={async () => {
                if (!n.readAt) {
                  await api.markRead(n.id);
                  setUnreadCount((c) => Math.max(0, c - 1));
                }
                navigate(`/match/${n.matchId}`);
              }}
              className={`w-full rounded-2xl border p-3.5 text-left transition hover:border-emerald-500/40 ${
                n.readAt
                  ? 'border-white/10 bg-[#111827]/70'
                  : 'border-emerald-500/40 bg-emerald-500/10'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="text-sm font-bold text-white">{n.title}</div>
                <span className="shrink-0 text-[10px] text-slate-400">{formatRelative(n.createdAt)}</span>
              </div>
              <div className="mt-1 text-xs text-slate-300">{n.body}</div>
              <div className="mt-2 flex items-center gap-2 text-[10px] font-semibold">
                {n.pushSent && (
                  <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-emerald-300">
                    Push enviado
                  </span>
                )}
                {n.telegramSent && (
                  <span className="rounded-md bg-sky-500/20 px-1.5 py-0.5 text-sky-300">
                    Telegram enviado
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
