-- Postgres schema for when Business City outgrows the JSON store.
-- Each table maps to one collection in shared/engine.js (db.users, db.buildings, ...).

create table users (
  id text primary key,
  name text not null,
  email text unique,
  pass_hash text, pass_salt text,
  coins integer not null default 0,
  streak_count integer not null default 0, streak_last date, streak_freezes integer not null default 1, streak_freeze_week date,
  ref_code text unique not null, referred_by text references users(id), ref_qualified integer not null default 0, bonus_floors integer not null default 0,
  avatar jsonb not null default '{}',
  created_at timestamptz not null default now(), last_active timestamptz not null default now()
);

create table sessions (token text primary key, user_id text not null references users(id) on delete cascade, expires_at timestamptz not null);

create table buildings (
  id text primary key,
  plot_id text not null,
  owner_id text not null references users(id),
  district char(1) not null,
  name text not null default '', tagline text not null default '',
  template text not null, primary_color char(7) not null, accent_color char(7) not null,
  floors integer not null default 1, roof text not null default 'none', status text not null default 'open',
  website text not null default '', logo text, story text not null default '',
  board jsonb not null default '{}', products jsonb not null default '[]', team jsonb not null default '[]', jobs jsonb not null default '[]', perk jsonb,
  ent jsonb not null default '{"floors":[],"pro":0,"featured":0}',
  verified boolean not null default false, verify_token text not null,
  share_count integer not null default 0, demo boolean not null default false,
  archived boolean not null default false, archived_reason text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), opened_at timestamptz, last_active timestamptz not null default now()
);
create unique index one_live_building_per_plot on buildings(plot_id) where not archived;

create table plots (
  id text primary key, owner_id text not null references users(id), building_id text not null references buildings(id),
  kind text not null check (kind in ('free','paid')), paid_until timestamptz, claimed_at timestamptz not null default now()
);
create unique index one_free_plot_per_user on plots(owner_id) where kind = 'free';

create table daily_stats (building_id text references buildings(id), day date, visits integer default 0, uniques integer default 0, clicks integer default 0, product_clicks jsonb default '{}', primary key (building_id, day));
create table user_days (user_id text references users(id), day date, visited text[] default '{}', districts text[] default '{}', clicks integer default 0, reviews integer default 0, done text[] default '{}', primary key (user_id, day));
create table user_weeks (user_id text references users(id), week date, votes integer default 0, done text[] default '{}', primary key (user_id, week));

create table reviews (id text primary key, building_id text references buildings(id), user_id text references users(id), rating smallint check (rating between 1 and 5), body text not null, created_at timestamptz default now(), unique (building_id, user_id));
create table listings (id text primary key, building_id text references buildings(id), asking bigint not null, mrr bigint, age_months integer, reason text, includes text, active boolean default true, created_at timestamptz default now());
create table inquiries (id text primary key, listing_id text references listings(id), user_id text references users(id), message text not null, created_at timestamptz default now(), unique (listing_id, user_id));
create table pitches (id text primary key, building_id text references buildings(id), week date not null, title text, votes integer default 0, created_at timestamptz default now(), unique (building_id, week));
create table votes (week date, user_id text references users(id), pitch_id text references pitches(id), primary key (week, user_id));
create table redemptions (user_id text references users(id), building_id text references buildings(id), at timestamptz default now(), primary key (user_id, building_id));
create table billboards (spot text primary key, building_id text references buildings(id), body text, until timestamptz not null);
create table orders (id text primary key, user_id text references users(id), sku text not null, target text not null, extra text, amount integer not null, status text not null, payment_id text, created_at timestamptz default now(), paid_at timestamptz);
create table purchases (id text primary key, user_id text references users(id), sku text, target text, amount integer, provider text, ref text, created_at timestamptz default now());
create table feed (id text primary key, type text, body text, building_id text, created_at timestamptz default now());
create table reports (id text primary key, building_id text references buildings(id), user_id text, reason text, status text default 'open', created_at timestamptz default now());

-- Visitor traffic engine. buildings also gains: deal jsonb ({title, code, free, until, days}); ent.drop timestamptz.
-- users gains: passport jsonb ({d, l, hq, rings, citizen}) and via text (the HQ whose link brought them).
-- user_days gains deals text[] and drops text[]; daily_stats gains deals and drops integers; user_weeks gains race smallint.
create table deal_claims (user_id text references users(id), building_id text references buildings(id), at timestamptz default now(), primary key (user_id, building_id));
create table crowd (week date, building_id text references buildings(id), arrivals integer default 0, signups integer default 0, primary key (week, building_id));
create table crowd_settled (week date primary key, winners jsonb not null);
create table races (week date, user_id text references users(id), best_ms integer not null check (best_ms >= 15000), primary key (week, user_id));
