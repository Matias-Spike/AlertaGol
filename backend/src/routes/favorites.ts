import { Router } from 'express';
import { db } from '../db/adapter';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

router.post('/leagues/:leagueId', async (req, res) => {
  const { leagueId } = req.params;
  const league = await db.queryOne('SELECT id FROM leagues WHERE id = $1', [leagueId]);
  if (!league) {
    res.status(404).json({ error: 'Liga no encontrada.' });
    return;
  }
  await db.execute(
    'INSERT INTO user_favorite_leagues (user_id, league_id) VALUES ($1, $2) ON CONFLICT (user_id, league_id) DO NOTHING',
    [req.user!.id, leagueId]
  );
  res.json({ ok: true, leagueId, favorite: true });
});

router.delete('/leagues/:leagueId', async (req, res) => {
  await db.execute('DELETE FROM user_favorite_leagues WHERE user_id = $1 AND league_id = $2', [
    req.user!.id,
    req.params.leagueId,
  ]);
  res.json({ ok: true, leagueId: req.params.leagueId, favorite: false });
});

router.post('/teams/:teamId', async (req, res) => {
  const { teamId } = req.params;
  const team = await db.queryOne('SELECT id FROM teams WHERE id = $1', [teamId]);
  if (!team) {
    res.status(404).json({ error: 'Equipo no encontrado.' });
    return;
  }
  await db.execute(
    'INSERT INTO user_favorite_teams (user_id, team_id) VALUES ($1, $2) ON CONFLICT (user_id, team_id) DO NOTHING',
    [req.user!.id, teamId]
  );
  res.json({ ok: true, teamId, favorite: true });
});

router.delete('/teams/:teamId', async (req, res) => {
  await db.execute('DELETE FROM user_favorite_teams WHERE user_id = $1 AND team_id = $2', [
    req.user!.id,
    req.params.teamId,
  ]);
  res.json({ ok: true, teamId: req.params.teamId, favorite: false });
});

router.post('/matches/:matchId', async (req, res) => {
  const { matchId } = req.params;
  const match = await db.queryOne('SELECT id FROM matches WHERE id = $1', [matchId]);
  if (!match) {
    res.status(404).json({ error: 'Partido no encontrado.' });
    return;
  }
  await db.execute(
    `INSERT INTO user_followed_matches (user_id, match_id, created_at)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id, match_id) DO NOTHING`,
    [req.user!.id, matchId, new Date().toISOString()]
  );
  res.json({ ok: true, matchId, followed: true });
});

router.delete('/matches/:matchId', async (req, res) => {
  await db.execute('DELETE FROM user_followed_matches WHERE user_id = $1 AND match_id = $2', [
    req.user!.id,
    req.params.matchId,
  ]);
  res.json({ ok: true, matchId: req.params.matchId, followed: false });
});

export default router;
