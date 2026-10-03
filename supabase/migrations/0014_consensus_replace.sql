-- M14 (Session 6, T6.3): replace a generation's latest consensus snapshots in one transaction.
-- Rows are computed in packages/consensus (pure TS, CLAUDE.md rule 3); this function only stores them:
-- the previous latest rows of that generation lose is_latest and the new rows become latest, atomically,
-- so the partial unique index (generation, dimension, scope) WHERE is_latest never sees two latest rows
-- and readers never see a generation without latest rows. service_role only.

create or replace function replace_consensus_snapshots(
  p_generation_id uuid,
  p_as_of timestamptz,
  p_rows jsonb
) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  n int;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'VALIDATION_FAILED' using detail = 'p_rows must be a JSON array';
  end if;
  if exists (select 1 from jsonb_array_elements(p_rows) r where (r->>'generation_id')::uuid is distinct from p_generation_id) then
    raise exception 'VALIDATION_FAILED' using detail = 'every row must belong to p_generation_id';
  end if;

  update consensus_snapshots set is_latest = false
   where generation_id = p_generation_id and is_latest;

  insert into consensus_snapshots (generation_id, dimension, scope, as_of, review_count, pos, neu, neg,
                                   disagreement_index, algorithm_version, trim_split, source_ids, is_latest)
  select p_generation_id,
         (r->>'dimension')::claim_dimension,
         (r->>'scope')::consensus_scope,
         p_as_of,
         (r->>'review_count')::int,
         (r->>'pos')::int,
         (r->>'neu')::int,
         (r->>'neg')::int,
         (r->>'disagreement_index')::numeric,
         r->>'algorithm_version',
         case when jsonb_typeof(r->'trim_split') = 'array' then r->'trim_split' else null end,
         coalesce(array(select jsonb_array_elements_text(r->'source_ids'))::uuid[], '{}'),
         true
  from jsonb_array_elements(p_rows) r;
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function replace_consensus_snapshots(uuid, timestamptz, jsonb) from public, anon, authenticated;
grant execute on function replace_consensus_snapshots(uuid, timestamptz, jsonb) to service_role;
