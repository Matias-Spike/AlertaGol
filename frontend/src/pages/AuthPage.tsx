import React, { useEffect, useState } from 'react';
import { ArrowLeft, KeyRound, Send, Shield } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

export function AuthPage() {
  const { login, register, resetPassword } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedMode = searchParams.get('mode');

  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>(
    requestedMode === 'register'
      ? 'register'
      : requestedMode === 'forgot'
      ? 'forgot'
      : 'login'
  );
  const [hasUsers, setHasUsers] = useState(true);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Recuperación de contraseña (2 pasos)
  const [forgotStep, setForgotStep] = useState<1 | 2>(1);
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (requestedMode === 'register') setMode('register');
    else if (requestedMode === 'login') setMode('login');
    else if (requestedMode === 'forgot') {
      setMode('forgot');
      setForgotStep(1);
    }
  }, [requestedMode]);

  useEffect(() => {
    api
      .authStatus()
      .then((res) => {
        setHasUsers(res.hasUsers);
        if (!res.hasUsers && requestedMode !== 'login' && requestedMode !== 'forgot') {
          setMode('register');
        } else if (res.hasUsers && requestedMode !== 'register' && requestedMode !== 'forgot') {
          setMode('login');
        }
      })
      .catch(() => {});
  }, [requestedMode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setSubmitting(true);
    try {
      if (mode === 'register') {
        await register(email, password, displayName);
        navigate('/');
      } else if (mode === 'login') {
        await login(email, password);
        navigate('/');
      } else if (forgotStep === 1) {
        const res = await api.forgotPassword(email);
        setInfoMsg(res.message);
        setForgotStep(2);
      } else {
        await resetPassword(email, resetCode, newPassword);
        navigate('/');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ocurrió un error.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-sm space-y-4 pt-4">
      <div className="text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-2xl font-extrabold text-slate-950 shadow-lg shadow-emerald-500/30">
          {mode === 'forgot' ? <KeyRound className="h-6 w-6" /> : 'A'}
        </div>
        <h1 className="font-display mt-3 text-2xl font-extrabold text-white">
          {mode === 'register'
            ? 'Crea tu cuenta'
            : mode === 'forgot'
            ? 'Recuperar contraseña'
            : 'Bienvenido de vuelta'}
        </h1>
        <p className="mt-1 text-xs text-slate-400">
          {mode === 'forgot'
            ? 'Recupera el acceso en 1 minuto con un código de 6 dígitos.'
            : 'Alertas instantáneas de goles de tus equipos favoritos.'}
        </p>
      </div>

      {!hasUsers && mode === 'register' && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-200">
          <Shield className="h-4 w-4 shrink-0 mt-0.5 text-emerald-300" />
          <span>
            La primera cuenta registrada recibirá rol <b>Admin</b> automáticamente para usar el
            Simulador de Partidos en Vivo.
          </span>
        </div>
      )}

      {mode !== 'forgot' && (
        <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-white/5 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
              setInfoMsg('');
            }}
            className={`rounded-lg py-2 text-xs font-bold transition ${
              mode === 'login' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
            }`}
          >
            Iniciar sesión
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
              setInfoMsg('');
            }}
            className={`rounded-lg py-2 text-xs font-bold transition ${
              mode === 'register' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
            }`}
          >
            Crear cuenta
          </button>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-3 rounded-2xl border border-white/10 bg-[#111827] p-5"
      >
        {mode === 'forgot' && forgotStep === 1 && (
          <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-xs text-sky-100 space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-sky-300">
              <Send className="h-3.5 w-3.5" />
              ¿Cómo funciona?
            </div>
            <p className="leading-relaxed text-sky-100/90">
              Escribe tu correo. Si vinculaste <b>Telegram (@AlertaGolAppBot)</b>, te enviaremos un
              código de 6 dígitos al instante. Si no usas Telegram, pídele un código temporal al
              administrador.
            </p>
          </div>
        )}

        {mode === 'forgot' && forgotStep === 2 && infoMsg && (
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-100 leading-relaxed">
            {infoMsg}
          </div>
        )}

        {mode === 'register' && (
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">Nombre</label>
            <input
              required
              minLength={2}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Ej. Carlos Mendoza"
              className="w-full rounded-xl border border-white/10 bg-[#0b101d] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-300">Correo</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="tu@correo.com"
            className="w-full rounded-xl border border-white/10 bg-[#0b101d] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none"
          />
        </div>

        {(mode === 'login' || mode === 'register') && (
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">Contraseña</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
              className="w-full rounded-xl border border-white/10 bg-[#0b101d] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none"
            />
            {mode === 'login' && (
              <div className="mt-2 text-right">
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setForgotStep(1);
                    setError('');
                    setInfoMsg('');
                  }}
                  className="text-xs font-semibold text-emerald-400 hover:text-emerald-300"
                >
                  ¿Olvidaste tu contraseña?
                </button>
              </div>
            )}
          </div>
        )}

        {mode === 'forgot' && forgotStep === 2 && (
          <>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Código de 6 dígitos
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={resetCode}
                onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                className="w-full rounded-xl border border-white/10 bg-[#0b101d] px-3.5 py-2.5 text-center text-base font-extrabold tracking-[0.35em] text-emerald-300 placeholder:tracking-normal placeholder:font-normal placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Nueva contraseña
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full rounded-xl border border-white/10 bg-[#0b101d] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>
          </>
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
        >
          {submitting
            ? 'Cargando...'
            : mode === 'register'
            ? 'Registrarme'
            : mode === 'login'
            ? 'Entrar'
            : forgotStep === 1
            ? 'Enviar código por Telegram'
            : 'Guardar nueva contraseña y entrar'}
        </button>

        {mode === 'forgot' && (
          <div className="flex flex-col gap-2 pt-1 text-center">
            {forgotStep === 1 ? (
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setInfoMsg('Ingresa el código de 6 dígitos que recibiste en Telegram o del administrador.');
                  setForgotStep(2);
                }}
                className="text-xs font-semibold text-sky-300 hover:text-sky-200"
              >
                Ya tengo un código de 6 dígitos →
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setInfoMsg('');
                  setForgotStep(1);
                }}
                className="text-xs font-semibold text-slate-400 hover:text-white"
              >
                Volver a pedir código
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setMode('login');
                setForgotStep(1);
                setError('');
                setInfoMsg('');
              }}
              className="inline-flex items-center justify-center gap-1 text-xs font-semibold text-slate-400 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Volver a Iniciar sesión
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
