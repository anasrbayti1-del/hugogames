import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';

for (const d of ['schematics', 'images']) mkdirSync(join(config.dataDir, d), { recursive: true });
const raw = new DatabaseSync(join(config.dataDir, 'hugogames.db'));
raw.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA synchronous=NORMAL; PRAGMA busy_timeout=4000; PRAGMA secure_delete=ON;');

// Jede Migration läuft genau einmal. Neue Änderungen hinten anhängen, alte nie bearbeiten.
const migrations = [
  `
  CREATE TABLE users(
    id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    pass_hash TEXT NOT NULL, recovery_hash TEXT NOT NULL,
    bio TEXT NOT NULL DEFAULT '', avatar TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'user',
    ban_reason TEXT, settings TEXT NOT NULL DEFAULT '{}',
    created_at INTEGER NOT NULL, last_seen INTEGER NOT NULL);
  CREATE TABLE sessions(
    token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL, last_used INTEGER NOT NULL, expires_at INTEGER NOT NULL, agent TEXT NOT NULL DEFAULT '');
  CREATE INDEX sessions_user ON sessions(user_id);
  CREATE TABLE stats(
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, game TEXT NOT NULL,
    wins INTEGER NOT NULL DEFAULT 0, losses INTEGER NOT NULL DEFAULT 0, draws INTEGER NOT NULL DEFAULT 0,
    streak INTEGER NOT NULL DEFAULT 0, best_streak INTEGER NOT NULL DEFAULT 0,
    rating INTEGER NOT NULL DEFAULT 1000, ranked INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY(user_id, game));
  CREATE INDEX stats_game ON stats(game, rating DESC);
  CREATE TABLE matches(
    id INTEGER PRIMARY KEY, game TEXT NOT NULL, ranked INTEGER NOT NULL, reason TEXT NOT NULL DEFAULT '',
    started_at INTEGER NOT NULL, ended_at INTEGER NOT NULL);
  CREATE TABLE match_players(
    match_id INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE, seat INTEGER NOT NULL,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL, outcome TEXT NOT NULL,
    rating_delta INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(match_id, seat));
  CREATE INDEX match_players_user ON match_players(user_id, match_id DESC);
  CREATE TABLE friendships(
    a INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, b INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    requested_by INTEGER NOT NULL, accepted INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL,
    PRIMARY KEY(a, b), CHECK(a < b));
  CREATE INDEX friendships_b ON friendships(b);
  CREATE TABLE blocks(
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    blocked_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY(user_id, blocked_id));
  CREATE TABLE achievements(
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, key TEXT NOT NULL, earned_at INTEGER NOT NULL,
    PRIMARY KEY(user_id, key));
  CREATE TABLE notifications(
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type TEXT NOT NULL, data TEXT NOT NULL, read INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
  CREATE INDEX notifications_user ON notifications(user_id, id DESC);
  CREATE TABLE tickets(
    id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    guest_name TEXT, guest_hash TEXT UNIQUE, category TEXT NOT NULL, subject TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
  CREATE INDEX tickets_user ON tickets(user_id, updated_at DESC);
  CREATE TABLE ticket_messages(
    id INTEGER PRIMARY KEY, ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    author_id INTEGER REFERENCES users(id) ON DELETE SET NULL, staff INTEGER NOT NULL DEFAULT 0,
    body TEXT NOT NULL, created_at INTEGER NOT NULL);
  CREATE INDEX ticket_messages_ticket ON ticket_messages(ticket_id, id);
  CREATE TABLE schematics(
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL, description TEXT NOT NULL, category TEXT NOT NULL, mc_version TEXT NOT NULL DEFAULT '',
    format TEXT NOT NULL, file_key TEXT NOT NULL, file_size INTEGER NOT NULL,
    w INTEGER NOT NULL, h INTEGER NOT NULL, l INTEGER NOT NULL, blocks INTEGER NOT NULL,
    materials TEXT NOT NULL, preview TEXT NOT NULL, downloads INTEGER NOT NULL DEFAULT 0,
    hidden INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
  CREATE INDEX schematics_list ON schematics(hidden, created_at DESC);
  CREATE TABLE schematic_downloads(
    schematic_id INTEGER NOT NULL REFERENCES schematics(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY(schematic_id, user_id));
  CREATE TABLE schematic_ratings(
    schematic_id INTEGER NOT NULL REFERENCES schematics(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, stars INTEGER NOT NULL,
    PRIMARY KEY(schematic_id, user_id));
  CREATE TABLE rooms(code TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL);
  `,
  // 2: Preise in Talern, Käufe, Vorschaubilder, Map Arts und Verwaltung eigener Angebote
  `
  ALTER TABLE users ADD COLUMN coins INTEGER NOT NULL DEFAULT 500;
  ALTER TABLE schematics ADD COLUMN kind TEXT NOT NULL DEFAULT 'schematic';
  ALTER TABLE schematics ADD COLUMN price INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE schematics ADD COLUMN state TEXT NOT NULL DEFAULT 'active';
  CREATE INDEX schematics_user ON schematics(user_id);
  CREATE INDEX schematics_kind ON schematics(kind, state, hidden, id DESC);
  CREATE TABLE schematic_images(
    key TEXT PRIMARY KEY, schematic_id INTEGER NOT NULL REFERENCES schematics(id) ON DELETE CASCADE, pos INTEGER NOT NULL);
  CREATE INDEX schematic_images_item ON schematic_images(schematic_id, pos);
  CREATE TABLE purchases(
    id INTEGER PRIMARY KEY, schematic_id INTEGER NOT NULL REFERENCES schematics(id) ON DELETE CASCADE,
    buyer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, price INTEGER NOT NULL, created_at INTEGER NOT NULL,
    UNIQUE(schematic_id, buyer_id));
  CREATE INDEX purchases_buyer ON purchases(buyer_id, id DESC);
  CREATE TABLE coin_log(
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    delta INTEGER NOT NULL, reason TEXT NOT NULL, label TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
  CREATE INDEX coin_log_user ON coin_log(user_id, id DESC);
  `,
  // 3: Spielen ohne Konto
  'ALTER TABLE users ADD COLUMN guest INTEGER NOT NULL DEFAULT 0',
];
const have = raw.prepare('PRAGMA user_version').get().user_version;
for (let v = have; v < migrations.length; v++) {
  raw.exec('BEGIN');
  try { raw.exec(migrations[v]); raw.exec(`PRAGMA user_version=${v + 1}`); raw.exec('COMMIT'); }
  catch (e) { raw.exec('ROLLBACK'); throw e; }
}

const cache = new Map();
const prep = (sql) => cache.get(sql) ?? (cache.set(sql, raw.prepare(sql)), cache.get(sql));

export const db = {
  get: (sql, ...p) => prep(sql).get(...p),
  all: (sql, ...p) => prep(sql).all(...p),
  run: (sql, ...p) => prep(sql).run(...p),
  tx(fn) {
    raw.exec('BEGIN IMMEDIATE');
    try { const r = fn(); raw.exec('COMMIT'); return r; } catch (e) { raw.exec('ROLLBACK'); throw e; }
  },
  close: () => raw.close(),
};
