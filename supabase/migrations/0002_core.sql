-- M2: core tables referenced by everything else.
-- users, app_config, markets, state_transitions, workflow_runs (02 §3.1, §3.3).

create or replace function set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create table users (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  app_role app_role not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger users_updated_at before update on users
  for each row execute function set_updated_at();

create table app_config (
  key text primary key,
  value text not null
);

create table markets (
  code char(2) primary key,
  name_ko text,
  locale text,
  currency_code char(3)
);

create table state_transitions (
  entity_type text not null,
  from_state text not null,
  to_state text not null,
  allowed_actor actor_type not null,
  primary key (entity_type, from_state, to_state, allowed_actor)
);

create table workflow_runs (
  id uuid primary key default gen_random_uuid(),
  job_type text not null,
  entity_type text,
  entity_id uuid,
  from_state text,
  to_state text,
  actor_type actor_type not null,
  actor_user_id uuid references users (id),
  model_provider text,
  model_id text,
  prompt_version text,
  input_hash text,
  input_tokens int,
  output_tokens int,
  latency_ms int,
  cost_usd numeric(10,4),
  -- 00 "Session 0 결정" D-07
  status text not null check (status in ('SUCCEEDED','FAILED','DENIED','NEEDS_HUMAN')),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  metrics jsonb,
  error text
);
create index workflow_runs_entity_idx on workflow_runs (entity_type, entity_id, started_at);
create index workflow_runs_status_idx on workflow_runs (status);

alter table users enable row level security;
alter table app_config enable row level security;
alter table markets enable row level security;
alter table state_transitions enable row level security;
alter table workflow_runs enable row level security;
