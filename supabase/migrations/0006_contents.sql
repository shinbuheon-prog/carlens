-- M6: contents, approvals, analytics, consensus snapshots (02 §3.2, §3.3).

create table contents (
  id uuid primary key default gen_random_uuid(),
  page_type page_type not null,
  -- hub/global: 1 generation, compare: 2
  generation_ids uuid[] not null,
  slug text not null,
  canonical_path text not null unique,
  locale text not null default 'ko-KR',
  title text,
  -- 00 D-24: WriterOutput shape {sections:[{section_key,text,claim_ids,trim_ids}]}
  body jsonb not null,
  status content_status not null default 'IDEA',
  version int not null default 1,
  content_hash text,
  preview_token text,
  generated_by_run uuid references workflow_runs (id),
  reviewed_by uuid references users (id),
  published_at timestamptz,
  stale_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (page_type = 'COMPARE' and cardinality(generation_ids) = 2)
    or (page_type <> 'COMPARE' and cardinality(generation_ids) = 1)
  )
);
create index contents_status_idx on contents (status);
create trigger contents_updated_at before update on contents
  for each row execute function set_updated_at();

create table content_claims (
  content_id uuid not null references contents (id),
  claim_id uuid not null references claims (id),
  section_key text not null,
  ordinal int,
  primary key (content_id, claim_id, section_key)
);

create table assets (
  id uuid primary key default gen_random_uuid(),
  content_id uuid references contents (id),
  asset_type text,
  storage_path text,
  template_version text,
  -- 02 §3.3, 05 §1: V1 public assets are OWN only
  rights_status rights_status not null check (rights_status = 'OWN'),
  render_params jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger assets_updated_at before update on assets
  for each row execute function set_updated_at();

create table publications (
  id uuid primary key default gen_random_uuid(),
  content_id uuid references contents (id),
  channel publication_channel not null,
  external_id text,
  channel_url text,
  -- 00 "Session 0 결정" D-07
  status text not null check (status in ('SCHEDULED','PUBLISHED','FAILED')),
  scheduled_at timestamptz,
  published_at timestamptz,
  utm jsonb,
  approved_by uuid references users (id),
  attempt_count int not null default 0,
  last_error text,
  idempotency_key text unique
);

create table approvals (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id uuid not null,
  stage text not null,
  decision approval_decision not null,
  actor_user_id uuid not null references users (id),
  entity_version int not null,
  entity_hash text not null,
  note text,
  created_at timestamptz not null default now()
);
create index approvals_entity_idx on approvals (entity_type, entity_id, stage, created_at desc);

create table analytics_events (
  id bigint generated always as identity primary key,
  session_id uuid not null,
  content_id uuid references contents (id),
  event_name event_name not null,
  dimension claim_dimension,
  payload jsonb,
  channel_ref text,
  occurred_at timestamptz not null default now()
);
create index analytics_events_session_idx on analytics_events (session_id, occurred_at);
create index analytics_events_name_idx on analytics_events (event_name, occurred_at);
create index analytics_events_content_idx on analytics_events (content_id, event_name);

create table consensus_snapshots (
  id uuid primary key default gen_random_uuid(),
  generation_id uuid references generations (id),
  dimension claim_dimension not null,
  scope consensus_scope not null,
  as_of timestamptz not null,
  review_count int not null,
  pos int not null,
  neu int not null,
  neg int not null,
  disagreement_index numeric(5,4),
  algorithm_version text not null,
  trim_split jsonb,
  source_ids uuid[],
  is_latest boolean not null default false,
  unique (generation_id, dimension, scope, as_of, algorithm_version)
);
create unique index consensus_snapshots_latest_idx
  on consensus_snapshots (generation_id, dimension, scope) where is_latest;

alter table contents enable row level security;
alter table content_claims enable row level security;
alter table assets enable row level security;
alter table publications enable row level security;
alter table approvals enable row level security;
alter table analytics_events enable row level security;
alter table consensus_snapshots enable row level security;
