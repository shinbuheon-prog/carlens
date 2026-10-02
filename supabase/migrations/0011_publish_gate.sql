-- M11: publish_gate_report(), check_publish_gate() (02 §5, 05 §7;
-- 00 C-03, C-10, D-09, D-10, D-24, D-25). Thresholds come from app_config.

create or replace function app_config_num(p_key text) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare v numeric;
begin
  select value::numeric into v from app_config where key = p_key;
  if v is null then
    raise exception 'VALIDATION_FAILED' using detail = format('app_config %s missing', p_key);
  end if;
  return v;
end $$;

-- Returns {content_id, passed, pre_approval_passed, checks:[{key, passed, reason, ...}]}.
-- pre_approval_passed ignores the APPROVAL_HASH check (C-03) and drives the approve button;
-- passed (all checks) is what check_publish_gate() and the PUBLISHED transition use.
create or replace function publish_gate_report(p_content_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  c contents%rowtype;
  checks jsonb := '[]'::jsonb;
  g uuid;
  n_claims int;
  n_total int;
  n_ok int;
  n_bad int;
  v_ratio numeric;
  v_hash text;
  v_found boolean;
  v_decision approval_decision;
  v_approved_hash text;
  min_sources numeric := app_config_num('MIN_INDEPENDENT_SOURCES');
  min_countries numeric := app_config_num('MIN_COUNTRIES');
  min_fact numeric := app_config_num('MIN_FACT_VERIFIED_RATIO');
  evidence_cov numeric := app_config_num('EVIDENCE_COVERAGE');
  mapping_cov numeric := app_config_num('MAPPING_COVERAGE');
  stale_days numeric := app_config_num('STALE_FACT_DAYS_UPDATE');
  require_delta boolean := (select value::boolean from app_config where key = 'REQUIRE_KR_DELTA_SECTION');
begin
  select * into c from contents where id = p_content_id;
  if not found then
    raise exception 'NOT_FOUND' using detail = format('content %s', p_content_id);
  end if;

  -- content_claims (D-25: zero claims fails the claim-based checks)
  select count(*) into n_claims from content_claims where content_id = c.id;

  if n_claims = 0 then
    checks := checks
      || jsonb_build_object('key', 'CLAIMS_APPROVED', 'passed', false, 'reason', 'EMPTY_SET')
      || jsonb_build_object('key', 'EVIDENCE', 'passed', false, 'reason', 'EMPTY_SET')
      || jsonb_build_object('key', 'RIGHTS', 'passed', false, 'reason', 'EMPTY_SET');
  else
    select count(*) into n_bad
    from content_claims cc join claims cl on cl.id = cc.claim_id
    where cc.content_id = c.id and cl.status <> 'APPROVED';
    checks := checks || jsonb_build_object('key', 'CLAIMS_APPROVED', 'passed', n_bad = 0,
      'reason', case when n_bad = 0 then null else 'CLAIM_NOT_APPROVED' end, 'failing', n_bad);

    -- every used claim: claim -> evidence -> review -> source chain (CLAUDE.md rule 2)
    select count(distinct cc.claim_id) into n_ok
    from content_claims cc
    join claims cl on cl.id = cc.claim_id
    join reviews r on r.id = cl.review_id
    join sources rs on rs.id = r.source_id
    where cc.content_id = c.id
      and exists (select 1 from claim_evidence e where e.claim_id = cl.id);
    select count(distinct claim_id) into n_total from content_claims where content_id = c.id;
    -- n_claims > 0 here, so n_total > 0; NULLIF still makes the division total
    v_ratio := n_ok::numeric / nullif(n_total, 0);
    checks := checks || jsonb_build_object('key', 'EVIDENCE', 'passed', v_ratio >= evidence_cov,
      'reason', case when v_ratio >= evidence_cov then null else 'CLAIM_WITHOUT_EVIDENCE' end,
      'actual', v_ratio, 'required', evidence_cov);

    select count(*) into n_bad
    from content_claims cc
    join claims cl on cl.id = cc.claim_id
    join reviews r on r.id = cl.review_id
    left join claim_evidence e on e.claim_id = cl.id
    left join sources es on es.id = e.source_id
    left join sources rs on rs.id = r.source_id
    where cc.content_id = c.id
      and (es.rights_status in ('UNKNOWN', 'RESTRICTED') or rs.rights_status in ('UNKNOWN', 'RESTRICTED'));
    checks := checks || jsonb_build_object('key', 'RIGHTS', 'passed', n_bad = 0,
      'reason', case when n_bad = 0 then null else 'RIGHTS_UNKNOWN_OR_RESTRICTED' end, 'failing', n_bad);
  end if;

  -- 05 §2: CONFLICT FACT claims are excluded from public content
  select count(*) into n_bad
  from content_claims cc
  where cc.content_id = c.id
    and (select cv.result from claim_verifications cv
         where cv.claim_id = cc.claim_id order by cv.verified_at desc limit 1) = 'CONFLICT';
  checks := checks || jsonb_build_object('key', 'NO_CONFLICT', 'passed', n_bad = 0,
    'reason', case when n_bad = 0 then null else 'CONFLICT_CLAIM_USED' end, 'failing', n_bad);

  -- 02 §5 / D-24: non-SAME (or unmapped) review used -> body must have a kr_delta section
  if require_delta then
    select count(*) into n_bad
    from content_claims cc
    join claims cl on cl.id = cc.claim_id
    join reviews r on r.id = cl.review_id
    left join trim_mappings tm on tm.review_trim_id = r.reviewed_trim_id and tm.status = 'CONFIRMED'
    where cc.content_id = c.id and (tm.id is null or tm.equivalence <> 'SAME');
    checks := checks || jsonb_build_object('key', 'KR_DELTA',
      'passed', n_bad = 0 or exists (
        select 1 from jsonb_array_elements(coalesce(c.body -> 'sections', '[]'::jsonb)) s
        where s ->> 'section_key' = 'kr_delta'),
      'reason', case when n_bad = 0 or exists (
        select 1 from jsonb_array_elements(coalesce(c.body -> 'sections', '[]'::jsonb)) s
        where s ->> 'section_key' = 'kr_delta') then null else 'KR_DELTA_SECTION_MISSING' end);
  end if;

  foreach g in array c.generation_ids loop
    -- MAPPING (C-10: reviews of ARCHIVED sources excluded; D-25: zero reviews fails)
    select count(*), count(*) filter (where r.status = 'MAPPED') into n_total, n_ok
    from reviews r join sources s on s.id = r.source_id
    where r.generation_id = g and s.status <> 'ARCHIVED';
    -- D-25: decide EMPTY_SET before any ratio is used; NULLIF keeps the division total
    v_ratio := n_ok::numeric / nullif(n_total, 0);
    if n_total = 0 then
      checks := checks || jsonb_build_object('key', 'MAPPING', 'generation_id', g,
        'passed', false, 'reason', 'EMPTY_SET', 'actual', null, 'required', mapping_cov);
    else
      checks := checks || jsonb_build_object('key', 'MAPPING', 'generation_id', g,
        'passed', v_ratio >= mapping_cov,
        'reason', case when v_ratio >= mapping_cov then null else 'REVIEW_NOT_MAPPED' end,
        'actual', v_ratio, 'required', mapping_cov);
    end if;

    -- INDEPENDENT_SOURCES / COUNTRIES (D-09)
    with eligible as (
      select distinct s.id, lower(btrim(s.publisher)) as publisher_key, s.country_code
      from sources s
      join reviews r on r.source_id = s.id and r.generation_id = g
      where s.source_type in ('ARTICLE', 'VIDEO')
        and s.status <> 'ARCHIVED'
        and s.publisher is not null
        and exists (select 1 from claims cl where cl.review_id = r.id and cl.status = 'APPROVED')
    )
    select count(distinct publisher_key), count(distinct country_code)
      into n_ok, n_total
    from eligible;
    checks := checks
      || jsonb_build_object('key', 'INDEPENDENT_SOURCES', 'generation_id', g,
           'passed', n_ok >= min_sources,
           'reason', case when n_ok >= min_sources then null else 'TOO_FEW_SOURCES' end,
           'actual', n_ok, 'required', min_sources)
      || jsonb_build_object('key', 'COUNTRIES', 'generation_id', g,
           'passed', n_total >= min_countries,
           'reason', case when n_total >= min_countries then null else 'TOO_FEW_COUNTRIES' end,
           'actual', n_total, 'required', min_countries);

    -- FACT_VERIFIED (D-10: latest result; UNVERIFIABLE/CONFLICT in denominator; D-25)
    select count(*),
           count(*) filter (where (
             select cv.result from claim_verifications cv
             where cv.claim_id = cl.id order by cv.verified_at desc limit 1) = 'VERIFIED')
      into n_total, n_ok
    from claims cl join reviews r on r.id = cl.review_id
    where r.generation_id = g and cl.status = 'APPROVED' and cl.claim_type = 'FACT';
    v_ratio := n_ok::numeric / nullif(n_total, 0);
    if n_total = 0 then
      checks := checks || jsonb_build_object('key', 'FACT_VERIFIED', 'generation_id', g,
        'passed', false, 'reason', 'EMPTY_SET', 'actual', null, 'required', min_fact);
    else
      checks := checks || jsonb_build_object('key', 'FACT_VERIFIED', 'generation_id', g,
        'passed', v_ratio >= min_fact,
        'reason', case when v_ratio >= min_fact then null else 'FACT_RATIO_BELOW_MIN' end,
        'actual', v_ratio, 'required', min_fact);
    end if;

    -- FRESHNESS: active KR trims verified within STALE_FACT_DAYS_UPDATE (D-25: none fails)
    select count(*),
           count(*) filter (where t.verified_at is null
                              or t.verified_at < now() - make_interval(days => stale_days::int))
      into n_total, n_bad
    from trims t
    where t.generation_id = g and t.market_code = 'KR' and t.active;
    if n_total = 0 then
      checks := checks || jsonb_build_object('key', 'FRESHNESS', 'generation_id', g,
        'passed', false, 'reason', 'EMPTY_SET', 'failing', 0, 'required_days', stale_days);
    else
      checks := checks || jsonb_build_object('key', 'FRESHNESS', 'generation_id', g,
        'passed', n_bad = 0,
        'reason', case when n_bad = 0 then null else 'KR_TRIM_STALE' end,
        'failing', n_bad, 'required_days', stale_days);
    end if;
  end loop;

  -- APPROVAL_HASH (C-03: reported separately, excluded from pre_approval_passed)
  v_hash := content_hash(c.id);
  select decision, entity_hash into v_decision, v_approved_hash
  from approvals
  where entity_type = 'content' and entity_id = c.id and stage = 'REVIEW_REQUIRED'
  order by created_at desc
  limit 1;
  v_found := found;
  checks := checks || jsonb_build_object('key', 'APPROVAL_HASH',
    'passed', v_found and v_decision = 'APPROVE' and v_approved_hash = v_hash,
    'reason', case
      when not v_found then 'NO_APPROVAL'
      when v_decision <> 'APPROVE' then 'NOT_APPROVED'
      when v_approved_hash <> v_hash then 'HASH_MISMATCH'
      else null end);

  return jsonb_build_object(
    'content_id', c.id,
    'passed', not exists (
      select 1 from jsonb_array_elements(checks) x where not (x ->> 'passed')::boolean),
    'pre_approval_passed', not exists (
      select 1 from jsonb_array_elements(checks) x
      where x ->> 'key' <> 'APPROVAL_HASH' and not (x ->> 'passed')::boolean),
    'checks', checks);
end $$;

create or replace function check_publish_gate(p_content_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (publish_gate_report(p_content_id) ->> 'passed')::boolean
$$;

revoke all on function app_config_num(text) from public, anon;
revoke all on function publish_gate_report(uuid) from public, anon;
revoke all on function check_publish_gate(uuid) from public, anon;
grant execute on function app_config_num(text), publish_gate_report(uuid), check_publish_gate(uuid)
  to authenticated, service_role;
