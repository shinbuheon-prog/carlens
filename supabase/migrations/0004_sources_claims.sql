-- M4: source -> review -> claim graph (02 §3.2) + source FKs on M3 tables.
-- Error messages equal the API error codes (03 §1, 00 D-23).

create table reviewers (
  id uuid primary key default gen_random_uuid(),
  display_name text not null,
  publisher text,
  country_code char(2),
  channel_url text,
  reviewer_type text,
  stats jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index reviewers_publisher_country_idx on reviewers (publisher, country_code);
create trigger reviewers_updated_at before update on reviewers
  for each row execute function set_updated_at();

create table sources (
  id uuid primary key default gen_random_uuid(),
  source_type source_type not null,
  canonical_url text not null,
  url_hash text not null unique,
  publisher text,
  reviewer_id uuid references reviewers (id),
  country_code char(2),
  language text,
  title text,
  published_at timestamptz,
  rights_status rights_status not null default 'UNKNOWN',
  ingestion_method ingestion_method not null,
  fetch_error text,
  raw_ref text,
  raw_content_hash text,
  status source_status not null default 'NEW',
  metadata jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index sources_status_rights_idx on sources (status, rights_status);
create trigger sources_updated_at before update on sources
  for each row execute function set_updated_at();

alter table trims
  add constraint trims_official_source_id_fkey
  foreign key (official_source_id) references sources (id);
alter table trim_price_history
  add constraint trim_price_history_source_id_fkey
  foreign key (source_id) references sources (id);

create table source_snapshots (
  id uuid primary key default gen_random_uuid(),
  source_id uuid references sources (id),
  captured_at timestamptz not null default now(),
  content_hash text,
  storage_ref text,
  parser_version text,
  -- 00 §6 RAW_TEXT_STORAGE: retention 90일
  retention_until timestamptz not null default (now() + interval '90 days'),
  metadata jsonb
);
create index source_snapshots_source_idx on source_snapshots (source_id, captured_at desc);

create table reviews (
  id uuid primary key default gen_random_uuid(),
  source_id uuid references sources (id),
  generation_id uuid references generations (id),
  reviewed_trim_id uuid references trims (id),
  market_code char(2),
  summary text,
  test_conditions jsonb,
  status review_status not null default 'EXTRACTED',
  extracted_at timestamptz
);
create index reviews_generation_status_idx on reviews (generation_id, status);
create index reviews_source_idx on reviews (source_id);

create table claims (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references reviews (id),
  dimension claim_dimension not null,
  polarity claim_polarity,
  intensity smallint check (intensity between 1 and 3),
  claim_type claim_type not null,
  paraphrase_ko text not null,
  original_excerpt text check (char_length(original_excerpt) <= 200),
  trim_dependent boolean not null default false,
  confidence numeric(4,3) check (confidence between 0 and 1),
  status claim_status not null default 'EXTRACTED',
  rejected_reason text,
  agent_run_id uuid references workflow_runs (id),
  reviewed_by uuid references users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index claims_review_status_idx on claims (review_id, status);
create index claims_dimension_status_idx on claims (dimension, status);
create trigger claims_updated_at before update on claims
  for each row execute function set_updated_at();

-- 02 §3.2: polarity NN for OPINION / COMPARISON
create or replace function claims_polarity_required() returns trigger
language plpgsql as $$
begin
  if new.claim_type in ('OPINION','COMPARISON') and new.polarity is null then
    raise exception 'VALIDATION_FAILED'
      using detail = 'polarity is required for OPINION and COMPARISON claims';
  end if;
  return new;
end $$;
create trigger claims_polarity_required before insert or update on claims
  for each row execute function claims_polarity_required();

-- 00 D-08 / D-23: an APPROVED claim's content is immutable.
-- Only status (APPROVED -> REJECTED via transition()), rejected_reason,
-- reviewed_by and updated_at may change.
create or replace function claims_immutable_when_approved() returns trigger
language plpgsql as $$
begin
  if old.status = 'APPROVED' and (
       new.review_id is distinct from old.review_id
    or new.dimension is distinct from old.dimension
    or new.polarity is distinct from old.polarity
    or new.intensity is distinct from old.intensity
    or new.claim_type is distinct from old.claim_type
    or new.paraphrase_ko is distinct from old.paraphrase_ko
    or new.original_excerpt is distinct from old.original_excerpt
    or new.trim_dependent is distinct from old.trim_dependent
    or new.confidence is distinct from old.confidence
    or new.agent_run_id is distinct from old.agent_run_id
    or new.created_at is distinct from old.created_at
  ) then
    raise exception 'CLAIM_IMMUTABLE'
      using detail = format('claim %s is APPROVED; reject it and create a new claim', old.id);
  end if;
  return new;
end $$;
create trigger claims_immutable_when_approved before update on claims
  for each row execute function claims_immutable_when_approved();

create table claim_evidence (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references claims (id),
  source_id uuid not null references sources (id),
  locator_type text not null check (locator_type in ('PARAGRAPH','TIMESTAMP','QUOTE_HASH','PAGE')),
  locator_value text not null,
  evidence_url text,
  source_revision_hash text,
  excerpt text check (char_length(excerpt) <= 200),
  evidence_hash text,
  created_at timestamptz not null default now(),
  unique (claim_id, source_id, locator_type, locator_value)
);

create table claim_verifications (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid references claims (id),
  method verification_method not null,
  result verification_result not null,
  evidence_source_id uuid references sources (id),
  verified_by uuid references users (id),
  note text,
  verified_at timestamptz not null default now()
);
create index claim_verifications_claim_idx on claim_verifications (claim_id, verified_at desc);

alter table reviewers enable row level security;
alter table sources enable row level security;
alter table source_snapshots enable row level security;
alter table reviews enable row level security;
alter table claims enable row level security;
alter table claim_evidence enable row level security;
alter table claim_verifications enable row level security;
