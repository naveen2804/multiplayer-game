import { Router, type Request, type RequestHandler, type Response } from 'express';
import { CLOSER_QUESTIONS } from '@parlor/games/closer';
import { sql } from './db.js';

/** Express 4 doesn't catch async rejections; route DB errors to the error middleware. */
const h =
  (fn: (req: Request, res: Response) => Promise<void>): RequestHandler =>
  (req, res, next) => {
    fn(req, res).catch(next);
  };

/**
 * Closer + Duo Space REST API. Async by nature — no sockets involved.
 * Everything is keyed by the space slug (the shared bookmarkable link)
 * plus a per-player id each partner stores client-side.
 */
export const closerRouter = Router();

const SLUG_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

function newSlug(): string {
  let s = '';
  for (let i = 0; i < 10; i++) s += SLUG_ALPHABET[Math.floor(Math.random() * SLUG_ALPHABET.length)];
  return s;
}

/** UTC calendar date, so both partners see the same "day" wherever they are. */
function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function dayIndex(createdAt: Date, date: string): number {
  const start = Date.UTC(
    createdAt.getUTCFullYear(),
    createdAt.getUTCMonth(),
    createdAt.getUTCDate()
  );
  const [y, m, d] = date.split('-').map(Number);
  const diff = Math.floor((Date.UTC(y, m - 1, d) - start) / 86_400_000);
  return Math.max(0, diff);
}

closerRouter.use((_req, res, next) => {
  if (!sql) {
    res.status(503).json({ error: 'DB_NOT_CONFIGURED' });
    return;
  }
  next();
});

// Create a Duo Space.
closerRouter.post('/spaces', h(async (_req, res) => {
  const [space] = await sql!`
    insert into duo_spaces (slug) values (${newSlug()}) returning slug`;
  res.json({ slug: space.slug });
}));

// Space overview: who's in it.
closerRouter.get('/spaces/:slug', h(async (req, res) => {
  const [space] = await sql!`
    select id, slug, created_at from duo_spaces where slug = ${req.params.slug}`;
  if (!space) {
    res.status(404).json({ error: 'SPACE_NOT_FOUND' });
    return;
  }
  const players = await sql!`
    select id, display_name, seat from duo_players
    where duo_space_id = ${space.id} order by seat`;
  res.json({
    slug: space.slug,
    createdAt: space.created_at,
    players: players.map((p) => ({ id: p.id, name: p.display_name, seat: p.seat })),
  });
}));

// Claim a seat (or nothing left to claim).
closerRouter.post('/spaces/:slug/join', h(async (req, res) => {
  const name = String(req.body?.name ?? '').trim();
  if (!name || name.length > 24) {
    res.status(400).json({ error: 'INVALID_NAME' });
    return;
  }
  const [space] = await sql!`select id from duo_spaces where slug = ${req.params.slug}`;
  if (!space) {
    res.status(404).json({ error: 'SPACE_NOT_FOUND' });
    return;
  }
  const taken = await sql!`
    select seat from duo_players where duo_space_id = ${space.id}`;
  if (taken.length >= 2) {
    res.status(409).json({ error: 'SPACE_FULL' });
    return;
  }
  const seat = taken.some((r) => r.seat === 1) ? 2 : 1;
  const [player] = await sql!`
    insert into duo_players (duo_space_id, display_name, seat)
    values (${space.id}, ${name}, ${seat})
    returning id, seat`;
  res.json({ playerId: player.id, seat: player.seat });
}));

interface SpacePlayerRow {
  space_id: string;
  created_at: Date;
  player_id: string;
}

/** Validates slug+playerId together; the playerId acts as the space's password. */
async function findMembership(slug: string, playerId: string): Promise<SpacePlayerRow | null> {
  if (!playerId) return null;
  try {
    const [row] = await sql!`
      select s.id as space_id, s.created_at, p.id as player_id
      from duo_spaces s join duo_players p on p.duo_space_id = s.id
      where s.slug = ${slug} and p.id = ${playerId}`;
    return (row as SpacePlayerRow | undefined) ?? null;
  } catch {
    return null; // e.g. malformed uuid
  }
}

/** Consecutive days (ending today or yesterday) on which both partners answered. */
async function computeStreak(spaceId: string): Promise<number> {
  const rows = await sql!`
    select entry_date::text as d from closer_entries
    where duo_space_id = ${spaceId}
    group by entry_date having count(distinct player_id) >= 2
    order by entry_date desc limit 400`;
  const days = new Set(rows.map((r) => r.d));
  let streak = 0;
  const cursor = new Date();
  // A streak is alive if it includes today — or yesterday (today still pending).
  if (!days.has(cursor.toISOString().slice(0, 10))) cursor.setUTCDate(cursor.getUTCDate() - 1);
  while (days.has(cursor.toISOString().slice(0, 10))) {
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}

// Today's question + answer state for the requesting player.
closerRouter.get('/spaces/:slug/closer/today', h(async (req, res) => {
  const membership = await findMembership(req.params.slug, String(req.query.playerId ?? ''));
  if (!membership) {
    res.status(403).json({ error: 'NOT_A_MEMBER' });
    return;
  }
  const date = todayUtc();
  const qIndex = dayIndex(membership.created_at, date) % CLOSER_QUESTIONS.length;
  const entries = await sql!`
    select player_id, answer from closer_entries
    where duo_space_id = ${membership.space_id} and entry_date = ${date}`;
  const yours = entries.find((e) => e.player_id === membership.player_id);
  const partners = entries.find((e) => e.player_id !== membership.player_id);
  const both = !!yours && !!partners;
  res.json({
    date,
    question: CLOSER_QUESTIONS[qIndex],
    yourAnswer: yours?.answer ?? null,
    partnerAnswered: !!partners,
    // The whole point of Closer: answers unlock only when both are in.
    partnerAnswer: both ? partners!.answer : null,
    streak: await computeStreak(membership.space_id),
  });
}));

// Submit today's answer (one shot — no edits, keeps it honest).
closerRouter.post('/spaces/:slug/closer/answer', h(async (req, res) => {
  const membership = await findMembership(req.params.slug, String(req.body?.playerId ?? ''));
  if (!membership) {
    res.status(403).json({ error: 'NOT_A_MEMBER' });
    return;
  }
  const text = String(req.body?.text ?? '').trim().slice(0, 1000);
  if (!text) {
    res.status(400).json({ error: 'EMPTY_ANSWER' });
    return;
  }
  const date = todayUtc();
  const qIndex = dayIndex(membership.created_at, date) % CLOSER_QUESTIONS.length;
  const inserted = await sql!`
    insert into closer_entries (duo_space_id, entry_date, question_index, player_id, answer)
    values (${membership.space_id}, ${date}, ${qIndex}, ${membership.player_id}, ${text})
    on conflict (duo_space_id, entry_date, player_id) do nothing
    returning id`;
  if (inserted.length === 0) {
    res.status(409).json({ error: 'ALREADY_ANSWERED' });
    return;
  }
  res.json({ ok: true });
}));

// Past days where both answered — the couple's growing archive.
closerRouter.get('/spaces/:slug/closer/history', h(async (req, res) => {
  const membership = await findMembership(req.params.slug, String(req.query.playerId ?? ''));
  if (!membership) {
    res.status(403).json({ error: 'NOT_A_MEMBER' });
    return;
  }
  const rows = await sql!`
    select entry_date::text as date, question_index, player_id, answer
    from closer_entries
    where duo_space_id = ${membership.space_id} and entry_date < ${todayUtc()}
    order by entry_date desc, created_at asc limit 200`;
  const byDate = new Map<string, { question: string; yours: string | null; partners: string | null }>();
  for (const r of rows) {
    const day = byDate.get(r.date) ?? {
      question: CLOSER_QUESTIONS[r.question_index % CLOSER_QUESTIONS.length],
      yours: null,
      partners: null,
    };
    if (r.player_id === membership.player_id) day.yours = r.answer;
    else day.partners = r.answer;
    byDate.set(r.date, day);
  }
  const history = [...byDate.entries()]
    .filter(([, v]) => v.yours !== null && v.partners !== null)
    .map(([date, v]) => ({ date, ...v }));
  res.json({ history });
}));
