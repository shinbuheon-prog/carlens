-- M5: trim mappings (02 §3.1, 00 C-14, D-07).

create table trim_mappings (
  id uuid primary key default gen_random_uuid(),
  review_trim_id uuid references trims (id),
  kr_trim_id uuid references trims (id),
  equivalence trim_equivalence not null,
  delta_notes text,
  confidence numeric(4,3) check (confidence between 0 and 1),
  status text not null default 'PROPOSED' check (status in ('PROPOSED','CONFIRMED','REJECTED')),
  reviewed_by uuid references users (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
-- 00 C-14: at most one CONFIRMED mapping per review trim
-- (replaces 02 §3.1 UNIQUE(review_trim_id, kr_trim_id) WHERE CONFIRMED).
create unique index trim_mappings_one_confirmed_per_review_trim
  on trim_mappings (review_trim_id) where status = 'CONFIRMED';

create table trim_mapping_dimensions (
  mapping_id uuid not null references trim_mappings (id) on delete cascade,
  dimension claim_dimension not null,
  applicability dimension_applicability not null,
  reason text,
  primary key (mapping_id, dimension)
);

-- 02 §3.1: a CONFIRMED mapping has an applicability row for every dimension.
-- Deferred so the mapping and its 14 rows can be written in one transaction.
create or replace function trim_mappings_require_all_dimensions() returns trigger
language plpgsql as $$
declare
  m_id uuid;
  m_status text;
  n int;
  expected int := array_length(enum_range(null::claim_dimension), 1);
begin
  m_id := case when tg_table_name = 'trim_mappings' then new.id
               when tg_op = 'DELETE' then old.mapping_id
               else new.mapping_id end;
  select status into m_status from trim_mappings where id = m_id;
  if m_status = 'CONFIRMED' then
    select count(*) into n from trim_mapping_dimensions where mapping_id = m_id;
    if n <> expected then
      raise exception 'VALIDATION_FAILED'
        using detail = format('CONFIRMED mapping %s has %s of %s dimension rows', m_id, n, expected);
    end if;
  end if;
  return null;
end $$;

create constraint trigger trim_mappings_all_dimensions
  after insert or update on trim_mappings
  deferrable initially deferred
  for each row execute function trim_mappings_require_all_dimensions();

create constraint trigger trim_mapping_dimensions_all_dimensions
  after insert or update or delete on trim_mapping_dimensions
  deferrable initially deferred
  for each row execute function trim_mappings_require_all_dimensions();

alter table trim_mappings enable row level security;
alter table trim_mapping_dimensions enable row level security;
