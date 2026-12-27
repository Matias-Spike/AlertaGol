import React, { useEffect, useState } from 'react';
import { Shield } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

export function AuthPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedMode = searchParams.get('mode');

  const [mode, setMode] = useState<'login' | 'register'>(
    requestedMode === 'login' ? 'login' : 'register'
  );
  const [hasUsers, setHasUsers] = useState(true);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (requestedMode === 'register') setMode('register');
    else if (requestedMode === 'login') setMode('login');
  }, [requestedMode]);

  useEffect(() => {
    api
      .authStatus()
      .then((res) => {
        setHasUsers(res.hasUsers);
        if (res.hasUsers && requestedMode !== 'register') setMode('login');
      })
      .catch(() => {});
  }, [requestedMode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'register') {
        await register(email, password, displayName);
      } else {
        await login(email, password);
      }
      navigate('/');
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
          A
        </div>
        <h1 className="font-display mt-3 text-2xl font-extrabold text-white">
          {mode === 'register' ? 'Crea tu cuenta' : 'Bienvenido de vuelta'}
        </h1>
        <p className="mt-1 text-xs text-slate-400">
          Alertas instantáneas de goles de tus equipos favoritos.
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

      <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-white/5 p-1">
        <button
          type="button"
          onClick={() => {
            setMode('login');
            setError('');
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
          }}
          className={`rounded-lg py-2 text-xs font-bold transition ${
            mode === 'register' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
          }`}
        >
          Crear cuenta
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-3 rounded-2xl border border-white/10 bg-[#111827] p-5"
      >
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
        </div>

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
          {submitting ? 'Cargando...' : mode === 'register' ? 'Registrarme' : 'Entrar'}
        </button>
      </form>
    </div>
  );
}
