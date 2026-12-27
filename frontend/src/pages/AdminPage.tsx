import React, { useCallback, useEffect, useState } from 'react';
import { Copy, ExternalLink, KeyRound, Plus, Radio, RefreshCw, Trash2, Tv, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  api,
  League,
  MatchEventType,
  MatchItem,
  MonitorStatusResponse,
  Team,
} from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useLive } from '../context/LiveContext';

export function AdminPage() {
  const { user } = useAuth();
  const { liveVersion } = useLive();

  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [leagues, setLeagues] = useState<League[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [monitorStatus, setMonitorStatus] = useState<MonitorStatusResponse | null>(null);
  const [selectedId, setSelectedId] = useState('');

  // Inputs para disparar eventos
  const [minute, setMinute] = useState('65');
  const [playerName, setPlayerName] = useState('');
  const [assistName, setAssistName] = useState('');
  const [detail, setDetail] = useState('');

  // Editor de señal oficial Perú / YouTube Live
  const [editBroadcastPe, setEditBroadcastPe] = useState('');
  const [editStreamUrl, setEditStreamUrl] = useState('');
  const [editStreamLabel, setEditStreamLabel] = useState('');

  // Crear partido custom
  const [showCreate, setShowCreate] = useState(false);
  const [newLeagueId, setNewLeagueId] = useState('per.1');
  const [newHomeId, setNewHomeId] = useState('team-alianza');
  const [newAwayId, setNewAwayId] = useState('team-universitario');
  const [newBroadcastPe, setNewBroadcastPe] = useState('');
  const [newStreamUrl, setNewStreamUrl] = useState('');

  // Ayudar a un usuario a recuperar su contraseña
  const [resetEmail, setResetEmail] = useState('');
  const [generatedReset, setGeneratedReset] = useState<{
    email: string;
    displayName: string;
    code: string;
    expiresAt: string;
  } | null>(null);

  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    const [mRes, lRes, tRes, sRes] = await Promise.all([
      api.getMatches({ tab: 'all' }),
      api.getLeagues(),
      api.getTeams(),
      api.getMonitorStatus(),
    ]);
    setMatches(mRes.matches);
    setLeagues(lRes.leagues);
    setTeams(tRes.teams);
    setMonitorStatus(sRes);
    if (!selectedId && mRes.matches.length > 0) {
      setSelectedId(mRes.matches[0].id);
    }
  }, [selectedId]);

  useEffect(() => {
    if (user?.role === 'ADMIN') void loadData();
  }, [user?.role, loadData, liveVersion]);

  const selectedMatch = matches.find((m) => m.id === selectedId) || matches[0] || null;

  useEffect(() => {
    if (!selectedMatch) return;
    setEditBroadcastPe(selectedMatch.broadcast.channelPe || '');
    setEditStreamUrl(selectedMatch.broadcast.officialStreamUrl || '');
    setEditStreamLabel(selectedMatch.broadcast.officialStreamLabel || '');
    if (selectedMatch.minute) {
      setMinute(String(Math.min(120, selectedMatch.minute + 1)));
    }
  }, [selectedMatch?.id]);

  if (!user || user.role !== 'ADMIN') {
    return (
      <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-8 text-center">
        <Radio className="mx-auto h-9 w-9 text-rose-400" />
        <h1 className="font-display mt-3 text-lg font-extrabold text-white">Acceso restringido</h1>
        <p className="mt-1 text-xs text-slate-300">
          El Panel Simulador en Vivo es exclusivo para administradores.
        </p>
        <Link to="/" className="mt-4 inline-flex rounded-xl bg-white/10 px-4 py-2 text-xs font-bold text-white">
          Volver
        </Link>
      </div>
    );
  }

  const runAction = async (fn: () => Promise<void>) => {
    setErrorMsg('');
    setFeedback('');
    setBusy(true);
    try {
      await fn();
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Ocurrió un error.');
    } finally {
      setBusy(false);
    }
  };

  const triggerEvent = (type: MatchEventType, teamSide: 'HOME' | 'AWAY' | null) =>
    runAction(async () => {
      if (!selectedMatch) return;
      const parsedMin = minute ? Number(minute) : null;
      const res = await api.triggerSimEvent(selectedMatch.id, {
        type,
        teamSide,
        playerName: playerName.trim() || null,
        assistName: assistName.trim() || null,
        minute: Number.isFinite(parsedMin) ? parsedMin : null,
        detail: detail.trim() || null,
      });

      if (res.duplicate) {
        setFeedback('⚠️ Evento duplicado bloqueado automáticamente (idempotencia OK).');
      } else {
        setFeedback(
          `✅ ${type} registrado (${res.match.homeScore}-${res.match.awayScore}) • Notificados: ${res.dispatch.notifiedUsers} usuario(s) (Push: ${res.dispatch.pushSent}, Telegram: ${res.dispatch.telegramSent}).`
        );
        if (parsedMin) setMinute(String(Math.min(120, parsedMin + 2)));
        setPlayerName('');
        setAssistName('');
        setDetail('');
      }
    });

  const handleSaveBroadcast = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMatch) return;
    void runAction(async () => {
      await api.patchSimMatch(selectedMatch.id, {
        broadcastPe: editBroadcastPe.trim() || null,
        officialStreamUrl: editStreamUrl.trim() || null,
        officialStreamLabel: editStreamLabel.trim() || null,
      });
      setFeedback('✅ Señal "Dónde verlo en Perú" actualizada.');
    });
  };

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    void runAction(async () => {
      const res = await api.createSimMatch({
        leagueId: newLeagueId,
        homeTeamId: newHomeId,
        awayTeamId: newAwayId,
        status: 'LIVE',
        minute: 1,
        broadcastPe: newBroadcastPe.trim() || null,
        officialStreamUrl: newStreamUrl.trim() || null,
      });
      setSelectedId(res.matchId);
      setShowCreate(false);
      setNewBroadcastPe('');
      setNewStreamUrl('');
      setFeedback('✅ Partido demo creado y listo para simular.');
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="font-display flex items-center gap-2 text-2xl font-extrabold text-white">
            <Radio className="h-6 w-6 text-emerald-400" />
            Simulador en Vivo
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Dispara goles y eventos reales por el motor Fan-Out (Push + Telegram + Alertas).
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-bold text-white hover:bg-white/10"
        >
          <Plus className="h-4 w-4 text-emerald-400" />
          Nuevo
        </button>
      </div>

      {/* Motor de Datos Reales (Fase 2) */}
      <section className="rounded-2xl border border-emerald-500/25 bg-[#0e1920] p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-white">Motor de Datos Reales</h2>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  monitorStatus?.lastTick?.mode === 'ACTIVE'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-slate-700/70 text-slate-300'
                }`}
              >
                {monitorStatus?.lastTick?.mode || 'INICIANDO'}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Proveedores: {monitorStatus?.activeProviders.join(' • ') || 'Cargando...'}
            </p>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void runAction(async () => {
                const res = await api.triggerManualSync();
                setFeedback(
                  `✅ Sync ${res.syncType} completado (${res.durationMs}ms): ${res.matchesSynced} partidos revisados, ${res.matchesCreated} nuevos, ${res.eventsDetected} eventos.`
                );
              })
            }
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
            Sincronizar
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-black/25 p-2">
            <div className="text-base font-extrabold text-white tabular-nums">
              {monitorStatus?.counts.real ?? 0}
            </div>
            <div className="text-[10px] text-slate-400">Reales (ESPN/API)</div>
          </div>
          <div className="rounded-xl bg-black/25 p-2">
            <div className="text-base font-extrabold text-rose-300 tabular-nums">
              {monitorStatus?.counts.live ?? 0}
            </div>
            <div className="text-[10px] text-slate-400">En Vivo</div>
          </div>
          <div className="rounded-xl bg-black/25 p-2">
            <div className="text-base font-extrabold text-indigo-300 tabular-nums">
              {monitorStatus?.counts.simulator ?? 0}
            </div>
            <div className="text-[10px] text-slate-400">Demo</div>
          </div>
        </div>
        {(monitorStatus?.counts.simulator ?? 0) > 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void runAction(async () => {
                const res = await api.purgeAllSimMatches();
                setSelectedId('');
                setFeedback(`🧹 Se eliminaron ${res.deleted} simulación(es) de prueba.`);
              })
            }
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/20"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Borrar todas las simulaciones ({monitorStatus?.counts.simulator})
          </button>
        )}
      </section>

      {/* Botones demo rápidos */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void runAction(async () => {
              const res = await api.quickDemoMatch('peru');
              setSelectedId(res.matchId);
              setFeedback('✅ Clásico Demo Liga 1 creado en vivo.');
            })
          }
          className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 py-2.5 px-3 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
        >
          <Zap className="h-4 w-4" /> Demo Liga 1 Perú
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void runAction(async () => {
              const res = await api.quickDemoMatch('champions');
              setSelectedId(res.matchId);
              setFeedback('✅ Demo Champions creado en vivo.');
            })
          }
          className="flex items-center justify-center gap-1.5 rounded-xl border border-indigo-500/40 bg-indigo-500/15 py-2.5 px-3 text-xs font-bold text-indigo-200 hover:bg-indigo-500/25"
        >
          <Zap className="h-4 w-4" /> Demo Champions
        </button>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreateCustom}
          className="space-y-3 rounded-2xl border border-white/15 bg-[#111827] p-4"
        >
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
            Crear partido demo personalizado
          </div>
          <select
            value={newLeagueId}
            onChange={(e) => setNewLeagueId(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-[#0b101d] px-3 py-2 text-xs text-white"
          >
            {leagues.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={newHomeId}
              onChange={(e) => setNewHomeId(e.target.value)}
              className="rounded-xl border border-white/10 bg-[#0b101d] px-3 py-2 text-xs text-white"
            >
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  Local: {t.name}
                </option>
              ))}
            </select>
            <select
              value={newAwayId}
              onChange={(e) => setNewAwayId(e.target.value)}
              className="rounded-xl border border-white/10 bg-[#0b101d] px-3 py-2 text-xs text-white"
            >
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  Visita: {t.name}
                </option>
              ))}
            </select>
          </div>
          <input
            value={newBroadcastPe}
            onChange={(e) => setNewBroadcastPe(e.target.value)}
            placeholder="Canal Perú opcional (ej. L1MAX / ESPN)"
            className="w-full rounded-xl border border-white/10 bg-[#0b101d] px-3 py-2 text-xs text-white placeholder:text-slate-500"
          />
          <input
            value={newStreamUrl}
            onChange={(e) => setNewStreamUrl(e.target.value)}
            placeholder="URL oficial opcional (https://youtube.com/...)"
            className="w-full rounded-xl border border-white/10 bg-[#0b101d] px-3 py-2 text-xs text-white placeholder:text-slate-500"
          />
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-emerald-500 py-2 text-xs font-bold text-slate-950"
          >
            Crear partido en vivo
          </button>
        </form>
      )}

      {feedback && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-semibold text-emerald-200">
          {feedback}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Selector de partido */}
      <section className="rounded-2xl border border-white/10 bg-[#111827] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-bold text-slate-300">Partido a controlar</label>
          {selectedMatch && (
            <div className="flex items-center gap-2">
              <Link
                to={`/match/${selectedMatch.id}`}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300 hover:underline"
              >
                Ver detalle <ExternalLink className="h-3 w-3" />
              </Link>
              <button
                type="button"
                onClick={() =>
                  void runAction(async () => {
                    await api.deleteSimMatch(selectedMatch.id);
                    setSelectedId('');
                    setFeedback('Partido eliminado.');
                  })
                }
                className="rounded-lg p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                title="Eliminar partido"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        <select
          value={selectedMatch?.id || ''}
          onChange={(e) => setSelectedId(e.target.value)}
          className="w-full rounded-xl border border-white/10 bg-[#0b101d] px-3 py-2.5 text-sm font-semibold text-white"
        >
          {matches.map((m) => (
            <option key={m.id} value={m.id}>
              [{m.status}] {m.homeTeam.name} {m.homeScore}-{m.awayScore} {m.awayTeam.name} (
              {m.league.name})
            </option>
          ))}
        </select>

        {selectedMatch && (
          <>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                min={1}
                max={130}
                value={minute}
                onChange={(e) => setMinute(e.target.value)}
                placeholder="Min"
                className="rounded-xl border border-white/10 bg-[#0b101d] px-3 py-2 text-xs text-white"
              />
              <input
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Jugador / Goleador"
                className="col-span-2 rounded-xl border border-white/10 bg-[#0b101d] px-3 py-2 text-xs text-white placeholder:text-slate-500"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={assistName}
                onChange={(e) => setAssistName(e.target.value)}
                placeholder="Asistencia (opcional)"
                className="rounded-xl border border-white/10 bg-[#0b101d] px-3 py-2 text-xs text-white placeholder:text-slate-500"
              />
              <input
                value={detail}
                onChange={(e) => setDetail(e.target.value)}
                placeholder="Detalle (opcional)"
                className="rounded-xl border border-white/10 bg-[#0b101d] px-3 py-2 text-xs text-white placeholder:text-slate-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => void triggerEvent('GOL', 'HOME')}
                className="rounded-xl bg-emerald-500 py-3 px-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
              >
                ⚽ Gol {selectedMatch.homeTeam.shortName}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void triggerEvent('GOL', 'AWAY')}
                className="rounded-xl bg-emerald-500 py-3 px-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
              >
                ⚽ Gol {selectedMatch.awayTeam.shortName}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void triggerEvent('TARJETA_ROJA', 'HOME')}
                className="rounded-xl border border-rose-500/40 bg-rose-500/15 py-2.5 text-xs font-bold text-rose-200 hover:bg-rose-500/25"
              >
                🟥 Roja {selectedMatch.homeTeam.shortName}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void triggerEvent('TARJETA_ROJA', 'AWAY')}
                className="rounded-xl border border-rose-500/40 bg-rose-500/15 py-2.5 text-xs font-bold text-rose-200 hover:bg-rose-500/25"
              >
                🟥 Roja {selectedMatch.awayTeam.shortName}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => void triggerEvent('GOL_ANULADO', 'HOME')}
                className="rounded-xl border border-orange-500/40 bg-orange-500/15 py-2 text-[11px] font-bold text-orange-200 hover:bg-orange-500/25"
              >
                📺 VAR Gol anulado ({selectedMatch.homeTeam.shortName})
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void triggerEvent('RECORDATORIO', null)}
                className="rounded-xl border border-indigo-500/40 bg-indigo-500/15 py-2 text-[11px] font-bold text-indigo-200 hover:bg-indigo-500/25"
              >
                ⏰ Recordatorio 30m
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void triggerEvent('INICIO', null)}
                className="rounded-xl border border-sky-500/35 bg-sky-500/15 py-2 text-[11px] font-bold text-sky-200"
              >
                🟢 Inicio
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void triggerEvent('MEDIO_TIEMPO', null)}
                className="rounded-xl border border-amber-500/35 bg-amber-500/15 py-2 text-[11px] font-bold text-amber-200"
              >
                ⏸️ M. Tiempo
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void triggerEvent('FINAL', null)}
                className="rounded-xl border border-white/20 bg-white/10 py-2 text-[11px] font-bold text-slate-200"
              >
                🏁 Final
              </button>
            </div>
          </>
        )}
      </section>

      {/* Editor rápido de "Dónde verlo en Perú" */}
      {selectedMatch && (
        <form
          onSubmit={handleSaveBroadcast}
          className="space-y-2.5 rounded-2xl border border-white/10 bg-[#111827] p-4"
        >
          <div className="flex items-center gap-2 text-xs font-bold text-white">
            <Tv className="h-4 w-4 text-emerald-400" />
            Dónde verlo en Perú / enlace oficial
          </div>
          <input
            value={editBroadcastPe}
            onChange={(e) => setEditBroadcastPe(e.target.value)}
            placeholder="Canal/plataforma en Perú (ej. L1MAX / ESPN / Disney+)"
            className="w-full rounded-xl border border-white/10 bg-[#0b101d] px-3 py-2 text-xs text-white placeholder:text-slate-500"
          />
          <input
            value={editStreamUrl}
            onChange={(e) => setEditStreamUrl(e.target.value)}
            placeholder="Enlace YouTube Live o resumen oficial (https://...)"
            className="w-full rounded-xl border border-white/10 bg-[#0b101d] px-3 py-2 text-xs text-white placeholder:text-slate-500"
          />
          <input
            value={editStreamLabel}
            onChange={(e) => setEditStreamLabel(e.target.value)}
            placeholder="Etiqueta del botón (ej. Ver resumen oficial en YouTube)"
            className="w-full rounded-xl border border-white/10 bg-[#0b101d] px-3 py-2 text-xs text-white placeholder:text-slate-500"
          />
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl border border-emerald-500/40 bg-emerald-500/15 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
          >
            Guardar datos de transmisión oficial
          </button>
        </form>
      )}

      {/* Soporte Admin: Generar código temporal de recuperación */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runAction(async () => {
            const res = await api.adminCreateResetCode(resetEmail.trim());
            setGeneratedReset({
              email: res.email,
              displayName: res.displayName,
              code: res.code,
              expiresAt: res.expiresAt,
            });
            setFeedback(`Código temporal generado para ${res.displayName}.`);
          });
        }}
        className="space-y-2.5 rounded-2xl border border-sky-500/30 bg-[#0f172a] p-4"
      >
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <KeyRound className="h-4 w-4 text-sky-400" />
          Ayudar a un usuario (Recuperar contraseña)
        </div>
        <p className="text-[11px] text-slate-400">
          Si un vecino no usa Telegram y olvidó su clave, genera un código temporal de un solo uso
          (15 min) para que él cree su nueva contraseña.
        </p>
        <input
          type="email"
          required
          value={resetEmail}
          onChange={(e) => setResetEmail(e.target.value)}
          placeholder="Correo del usuario (ej. vecino@correo.com)"
          className="w-full rounded-xl border border-white/10 bg-[#0b101d] px-3 py-2 text-sm text-white placeholder:text-slate-500"
        />
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-xl border border-sky-500/40 bg-sky-500/15 py-2 text-xs font-bold text-sky-200 hover:bg-sky-500/25"
        >
          Generar código temporal (15 min)
        </button>

        {generatedReset && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 space-y-2 text-center">
            <div className="text-[11px] text-emerald-200">
              Código para <b>{generatedReset.displayName}</b> ({generatedReset.email})
            </div>
            <div className="font-display text-3xl font-extrabold tracking-[0.25em] text-white">
              {generatedReset.code}
            </div>
            <button
              type="button"
              onClick={() => {
                const msg = `Tu código temporal de AlertaGol es: ${generatedReset.code} (válido 15 min). Entra a https://alertagol.onrender.com/auth, toca "¿Olvidaste tu contraseña?" → "Ya tengo un código de 6 dígitos" y crea tu nueva clave.`;
                navigator.clipboard?.writeText(msg);
                setFeedback('Mensaje listo copiado para pegar en WhatsApp.');
              }}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-500 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
            >
              <Copy className="h-3.5 w-3.5" />
              Copiar mensaje para WhatsApp
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
