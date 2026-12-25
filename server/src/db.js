import pg from 'pg';
export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
export const q = async (sql, args) => (await pool.query(sql, args)).rows;

export async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users(
      id SERIAL PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'fan' CHECK (role IN ('fan','admin')));
    CREATE TABLE IF NOT EXISTS balls(
      match_id TEXT NOT NULL, seq INTEGER NOT NULL, data JSONB NOT NULL,
      PRIMARY KEY (match_id, seq));
    CREATE INDEX IF NOT EXISTS balls_over_idx ON balls
      (match_id, (data->>'game'), (data->>'innings'), (data->>'over'));
    CREATE TABLE IF NOT EXISTS predictions(
      id SERIAL PRIMARY KEY, match_id TEXT NOT NULL,
      user_id INTEGER NOT NULL REFERENCES users(id),
      game INTEGER NOT NULL, innings INTEGER NOT NULL, over INTEGER NOT NULL,
      bucket SMALLINT NOT NULL, points INTEGER, created_at TIMESTAMPTZ DEFAULT now(),
      UNIQUE (match_id, user_id, game, innings, over));
    CREATE TABLE IF NOT EXISTS commentary(
      match_id TEXT NOT NULL, ball_seq INTEGER NOT NULL, text TEXT NOT NULL,
      source TEXT NOT NULL, created_at TIMESTAMPTZ DEFAULT now(), PRIMARY KEY (match_id, ball_seq));
    CREATE TABLE IF NOT EXISTS chat_messages(
      id SERIAL PRIMARY KEY, match_id TEXT NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id),
      name TEXT NOT NULL, text TEXT NOT NULL, created_at TIMESTAMPTZ DEFAULT now());
  `);
}
