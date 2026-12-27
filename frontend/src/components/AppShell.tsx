import React, { useState } from 'react';
import { Bell, CalendarClock, Flame, Radio, Search, Star, Table2, User, Volume2, VolumeX, X } from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLive } from '../context/LiveContext';
import { GlobalSearchModal } from './GlobalSearchModal';
import { OnboardingModal } from './OnboardingModal';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, unreadCount } = useAuth();
  const { connected, toast, dismissToast, soundEnabled, toggleSound } = useLive();
  const navigate = useNavigate();
  const [searchOpen, setSearchOpen] = useState(false);

  const navItems = [
    { to: '/', label: 'En Vivo', icon: Flame },
    { to: '/upcoming', label: 'Próximos', icon: CalendarClock },
    { to: '/favorites', label: 'Favoritos', icon: Star },
    { to: '/alerts', label: 'Alertas', icon: Bell, badge: unreadCount },
  ];

  return (
    <div className="min-h-dvh w-full max-w-full overflow-x-clip bg-[#090d16] text-slate-100 flex flex-col">
      {/* Header superior fijo */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#090d16]/95 backdrop-blur-sm transform-gpu safe-top">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-3 sm:px-4 pb-2.5 pt-1">
          <Link to="/" className="flex items-center gap-2 shrink-0 min-w-0">
            <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-slate-950 shadow-lg shadow-emerald-500/25">
              <span className="text-base sm:text-lg font-extrabold leading-none">A</span>
            </div>
            <div className="min-w-0">
              <div className="font-display text-sm sm:text-base font-extrabold tracking-tight text-white leading-tight">
                AlertaGol
              </div>
              <div className="flex items-center gap-1 text-[10px] sm:text-[11px] font-medium text-slate-400 whitespace-nowrap">
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    connected ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-amber-400'
                  }`}
                />
                {connected ? (
                  <>
                    <span className="hidden min-[390px]:inline">Tiempo real activo</span>
                    <span className="min-[390px]:hidden">En vivo</span>
                  </>
                ) : (
                  'Reconectando...'
                )}
              </div>
            </div>
          </Link>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-200 transition hover:bg-white/10"
              title="Buscar equipo, partido o liga"
              aria-label="Buscar equipo, partido o liga"
            >
              <Search className="h-4 w-4 text-emerald-400" />
            </button>
            <button
              type="button"
              onClick={toggleSound}
              className={`flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl border transition ${
                soundEnabled
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-white/10 bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white'
              }`}
              title={soundEnabled ? 'Sonido de gol activado' : 'Activar sonido de gol'}
              aria-label={soundEnabled ? 'Sonido de gol activado' : 'Activar sonido de gol'}
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
            <Link
              to="/standings"
              className="flex h-8 sm:h-9 items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-2 sm:px-2.5 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
              title="Tablas de posiciones"
            >
              <Table2 className="h-4 w-4 text-emerald-400" />
              <span className="hidden sm:inline">Tablas</span>
            </Link>
            {user?.role === 'ADMIN' && (
              <Link
                to="/admin"
                className="flex h-8 sm:h-9 items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-2 sm:px-3 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
              >
                <Radio className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Simulador</span>
              </Link>
            )}
            <Link
              to={user ? '/profile' : '/auth'}
              aria-label={user ? 'Mi perfil' : 'Iniciar sesión'}
              title={user ? user.displayName : 'Ingresar'}
              className="flex h-8 sm:h-9 items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-2 sm:px-3 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
            >
              <User className="h-4 w-4 text-emerald-400" />
              <span className="hidden sm:inline">{user ? user.displayName.split(' ')[0] : 'Ingresar'}</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Toast flotante de gol/alerta en vivo */}
      {toast && (
        <div className="fixed inset-x-0 top-16 z-50 mx-auto max-w-md px-3">
          <div
            role="button"
            tabIndex={0}
            onClick={() => {
              dismissToast();
              navigate(`/match/${toast.matchId}`);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                dismissToast();
                navigate(`/match/${toast.matchId}`);
              }
            }}
            className="flex items-start gap-3 rounded-2xl border border-emerald-400/50 bg-[#0d1917]/95 p-3.5 shadow-2xl shadow-emerald-950/60 backdrop-blur-xl cursor-pointer animate-goal-flash"
          >
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-emerald-300">{toast.title}</div>
              <div className="mt-0.5 text-xs text-slate-200 line-clamp-2">{toast.body}</div>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                dismissToast();
              }}
              className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              aria-label="Cerrar alerta"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Contenido principal */}
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-24 pt-4">{children}</main>

      {/* Navegación inferior fija (Mobile-First) */}
      <OnboardingModal />
      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#0b101d] transform-gpu safe-bottom">
        <div className="mx-auto grid max-w-2xl grid-cols-4 px-2 pt-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `relative flex flex-col items-center gap-1 rounded-xl py-1.5 text-[11px] font-semibold transition ${
                    isActive ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <div
                      className={`relative flex h-7 w-12 items-center justify-center rounded-full transition ${
                        isActive ? 'bg-emerald-500/15' : ''
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                      {item.badge && item.badge > 0 ? (
                        <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                          {item.badge > 99 ? '99+' : item.badge}
                        </span>
                      ) : null}
                    </div>
                    <span>{item.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
