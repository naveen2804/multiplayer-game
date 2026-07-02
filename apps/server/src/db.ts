import postgres from 'postgres';

/**
 * Postgres is optional: realtime games run without it. Async games (Closer,
 * Duo Spaces) need DATABASE_URL — their routes 503 cleanly when unset.
 */
const DATABASE_URL = process.env.DATABASE_URL;

const isLocal = !!DATABASE_URL && /localhost|127\.0\.0\.1/.test(DATABASE_URL);

export const sql = DATABASE_URL
  ? postgres(DATABASE_URL, {
      // pgbouncer/Supabase-pooler safe; harmless on a direct connection.
      prepare: false,
      ssl: isLocal ? false : 'require',
      max: 10,
    })
  : null;

export async function migrate(): Promise<void> {
  if (!sql) return;
  await sql`
    create table if not exists duo_spaces (
      id uuid primary key default gen_random_uuid(),
      slug text unique not null,
      created_at timestamptz not null default now()
    )`;
  await sql`
    create table if not exists duo_players (
      id uuid primary key default gen_random_uuid(),
      duo_space_id uuid not null references duo_spaces(id) on delete cascade,
      display_name text not null,
      seat smallint not null check (seat in (1, 2)),
      created_at timestamptz not null default now(),
      unique (duo_space_id, seat)
    )`;
  await sql`
    create table if not exists closer_entries (
      id uuid primary key default gen_random_uuid(),
      duo_space_id uuid not null references duo_spaces(id) on delete cascade,
      entry_date date not null,
      question_index int not null,
      player_id uuid not null references duo_players(id) on delete cascade,
      answer text not null,
      created_at timestamptz not null default now(),
      unique (duo_space_id, entry_date, player_id)
    )`;
}
