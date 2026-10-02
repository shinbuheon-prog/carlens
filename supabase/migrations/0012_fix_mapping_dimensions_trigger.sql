-- Fix for 0005_mappings.sql (already committed, so not edited in place):
-- the CASE expression referenced old.mapping_id / new.mapping_id while firing on
-- trim_mappings, whose rows have no such field (42703). Branch with IF instead so
-- each field is only resolved for the table that has it.

create or replace function trim_mappings_require_all_dimensions() returns trigger
language plpgsql as $$
declare
  m_id uuid;
  m_status text;
  n int;
  expected int := array_length(enum_range(null::claim_dimension), 1);
begin
  if tg_table_name = 'trim_mappings' then
    m_id := new.id;
  elsif tg_op = 'DELETE' then
    m_id := old.mapping_id;
  else
    m_id := new.mapping_id;
  end if;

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
