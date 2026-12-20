import { Pool } from "pg";

export const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });

// Cria as tabelas se ainda nao existirem. Pode rodar quantas vezes precisar.
export async function migrate(): Promise<void> {
  await pool.query(`
    create table if not exists users (
      id uuid primary key default gen_random_uuid(),
      username text not null,
      email text not null unique,
      password_hash text not null,
      role text not null default 'user' check (role in ('user', 'admin')),
      suspended boolean not null default false,
      created_at timestamptz not null default now()
    );
    create unique index if not exists users_username_lower on users (lower(username));

    create table if not exists sessions (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null references users(id) on delete cascade,
      token_hash text not null unique,
      expires_at timestamptz not null,
      created_at timestamptz not null default now()
    );

    create table if not exists instances (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null references users(id) on delete cascade,
      name text not null,
      type text not null check (type in ('rimuru', 'nazuna')),
      created_at timestamptz not null default now()
    );
    create index if not exists instances_user on instances (user_id);
    alter table instances add column if not exists status text not null default 'awaiting_connection';

    alter table instances add column if not exists settings jsonb not null default '{}'::jsonb;
    alter table instances add column if not exists phone_masked text;

    -- Sessao do WhatsApp (criptografada pelo proprio bot antes de gravar), uma por instancia.
    create table if not exists wa_auth (
      instance_id uuid not null references instances(id) on delete cascade,
      key text not null,
      value text not null,
      primary key (instance_id, key)
    );

    create table if not exists notifications (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null references users(id) on delete cascade,
      kind text not null,
      title text not null,
      body text,
      read boolean not null default false,
      created_at timestamptz not null default now()
    );
    create index if not exists notifications_user on notifications (user_id, created_at desc);
  `);
}
