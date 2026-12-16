// Vercel Serverless Function: /api/leaderboard
// Shared global leaderboard for all 12 JI LOCKMASTER Suite pages.
// Automatically uses Upstash Redis / Vercel KV when env vars are connected in Vercel,
// and falls back gracefully if no database is attached yet.

const VALID_GAMES = new Set([
  'lockmaster', 'drip-pan', 'boxing', 'cart', 'meeting',
  'diver', 'frogger', 'whack', 'invaders', 'packer',
  'retiring', 'nightshift'
]);
const MAX_ENTRIES_PER_GAME = 50;

// Fallback in-memory store (persists only per warm serverless instance if Redis isn't attached)
const memoryStore = new Map();

function getRedisConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
  if (!url || !token) return null;
  return { url: url.replace(/\/$/, ''), token };
}

async function redisCmd(cfg, commandArgs) {
  const resp = await fetch(cfg.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(commandArgs)
  });
  if (!resp.ok) {
    throw new Error(`Redis REST error: ${resp.status}`);
  }
  const data = await resp.json();
  return data.result;
}

function keyForGame(game) {
  return `ji_lockmaster:lb:v1:${game}`;
}

async function loadEntries(game) {
  const cfg = getRedisConfig();
  if (cfg) {
    const raw = await redisCmd(cfg, ['GET', keyForGame(game)]);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return memoryStore.get(game) || [];
}

async function saveEntries(game, entries) {
  const trimmed = entries.slice(0, MAX_ENTRIES_PER_GAME);
  const cfg = getRedisConfig();
  if (cfg) {
    await redisCmd(cfg, ['SET', keyForGame(game), JSON.stringify(trimmed)]);
  } else {
    memoryStore.set(game, trimmed);
  }
  return trimmed;
}

function sanitizeName(name) {
  const cleaned = String(name || '')
    .replace(/[^a-zA-Z0-9 _\-.#]/g, '')
    .trim()
    .toUpperCase()
    .slice(0, 16);
  return cleaned || 'LOCKMASTER';
}

function sanitizeEntry(body, game) {
  const score = Math.max(0, Math.min(9999999, Math.floor(Number(body.score) || 0)));
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    game,
    name: sanitizeName(body.name),
    score,
    detail: String(body.detail || '').trim().slice(0, 28),
    ts: Date.now()
  };

  if (game === 'cart') {
    const validKarts = new Set(['yellow', 'red', 'silver']);
    entry.kart = validKarts.has(body.kart) ? body.kart : 'yellow';
    entry.runs = Math.max(0, Math.min(999, Math.floor(Number(body.runs) || 0)));
    entry.clean = Boolean(body.clean);
  }

  return entry;
}

function sortEntries(entries) {
  return entries.sort((a, b) => (b.score - a.score) || ((b.runs || 0) - (a.runs || 0)) || (a.ts - b.ts));
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  const game = String((req.query && req.query.game) || (req.body && req.body.game) || 'cart').toLowerCase();
  if (!VALID_GAMES.has(game)) {
    return res.status(400).json({ error: 'Invalid game key' });
  }

  const persistent = Boolean(getRedisConfig());

  try {
    if (req.method === 'GET') {
      const entries = sortEntries(await loadEntries(game));
      return res.status(200).json({ game, persistent, entries });
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      const entry = sanitizeEntry(body, game);
      if (entry.score <= 0 && (entry.runs || 0) <= 0) {
        return res.status(400).json({ error: 'Score must be greater than 0' });
      }
      const existing = await loadEntries(game);
      existing.push(entry);
      const saved = await saveEntries(game, sortEntries(existing));
      return res.status(200).json({ game, persistent, entry, entries: saved });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(500).json({ error: 'Leaderboard storage error', detail: err.message });
  }
}
