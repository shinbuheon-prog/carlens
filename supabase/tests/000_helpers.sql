-- Shared DB test helpers and gate fixtures (T2.11). Loaded first by `supabase test db`
-- (files run in name order) and committed, so every later test file can use them.
-- All fixture data is SYNTHETIC (CLAUDE.md rule 7).

create extension if not exists pgtap with schema extensions;

create schema if not exists tests;

-- Run p_sql as a Supabase role with JWT claims, return 'OK' or the error message.
-- Simulates PostgREST: role 'authenticated' + sub, 'service_role', or 'anon'.
create or replace function tests.run_as(p_role text, p_uid uuid, p_sql text) returns text
language plpgsql as $$
declare v text;
begin
  perform set_config('request.jwt.claims',
    jsonb_build_object('role', p_role, 'sub', p_uid)::text, true);
  perform set_config('request.jwt.claim.role', p_role, true);
  perform set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), true);
  begin
    execute format('set local role %I', p_role);
    execute p_sql;
    v := 'OK';
  exception when others then
    v := sqlerrm;
  end;
  reset role;
  perform set_config('request.jwt.claims', '{}', true);
  perform set_config('request.jwt.claim.role', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  return v;
end $$;

-- Same, but returns the single value selected by p_sql (null on error).
create or replace function tests.value_as(p_role text, p_uid uuid, p_sql text) returns text
language plpgsql as $$
declare v text;
begin
  perform set_config('request.jwt.claims',
    jsonb_build_object('role', p_role, 'sub', p_uid)::text, true);
  perform set_config('request.jwt.claim.role', p_role, true);
  perform set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), true);
  begin
    execute format('set local role %I', p_role);
    execute p_sql into v;
  exception when others then
    v := null;
  end;
  reset role;
  perform set_config('request.jwt.claims', '{}', true);
  perform set_config('request.jwt.claim.role', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  return v;
end $$;

-- transition() call text for run_as.
create or replace function tests.transition_sql(
  p_entity_type text, p_id uuid, p_to text, p_actor actor_type, p_uid uuid default null)
returns text language sql immutable as $$
  select format('select transition(%L, %L, %L, %L, %L)',
                p_entity_type, p_id, p_to, p_actor, p_uid)
$$;

-- Put a row into a state directly (fixtures only; bypasses transition()).
create or replace function tests.force_status(p_table text, p_id uuid, p_status text) returns void
language plpgsql as $$
begin
  perform set_config('carlens.in_transition', 'on', true);
  execute format('update %I set status = %L where id = %L', p_table, p_status, p_id);
  perform set_config('carlens.in_transition', 'off', true);
end $$;

create or replace function tests.rand() returns text
language sql volatile as $$ select substr(md5(random()::text || clock_timestamp()::text), 1, 10) $$;

create or replace function tests.create_auth_user() returns uuid
language plpgsql as $$
declare v uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, aud, role)
  values (v, 'synthetic-' || v || '@synthetic.invalid', 'authenticated', 'authenticated');
  return v;
end $$;

create or replace function tests.create_user(p_role app_role default 'EDITOR') returns uuid
language plpgsql as $$
declare v uuid := tests.create_auth_user();
begin
  insert into public.users (id, display_name, app_role) values (v, 'SYNTHETIC user', p_role);
  return v;
end $$;

create or replace function tests.make_generation() returns uuid
language plpgsql as $$
declare r text := tests.rand(); b uuid; s uuid; v uuid; g uuid;
begin
  insert into brands (name, slug) values ('SYNTHETIC Brand ' || r, 'syn-brand-' || r) returning id into b;
  insert into segments (code, name_ko) values ('SYN_SEGMENT_' || r, 'SYNTHETIC 세그먼트') returning id into s;
  insert into vehicles (brand_id, segment_id, model_name, slug)
    values (b, s, 'SYNTHETIC Model ' || r, 'syn-model-' || r) returning id into v;
  insert into generations (vehicle_id, code, slug) values (v, 'SYN' || r, 'syn-gen-' || r) returning id into g;
  return g;
end $$;

-- A source + review for a generation. Review status defaults to MAPPED.
create or replace function tests.make_review(
  p_generation uuid,
  p_publisher text,
  p_country char(2),
  p_rights rights_status default 'LINK_ONLY',
  p_source_type source_type default 'ARTICLE',
  p_review_status review_status default 'MAPPED',
  p_reviewed_trim uuid default null)
returns uuid language plpgsql as $$
declare r text := tests.rand(); s uuid; rv uuid;
begin
  insert into sources (source_type, canonical_url, url_hash, publisher, country_code,
                       rights_status, ingestion_method)
  values (p_source_type, 'https://synthetic-fixture.invalid/' || r, 'syn-' || r, p_publisher,
          p_country, p_rights, 'MANUAL_TEXT')
  returning id into s;
  perform tests.force_status('sources', s, 'EXTRACTED');
  insert into reviews (source_id, generation_id, reviewed_trim_id, market_code)
  values (s, p_generation, p_reviewed_trim, p_country)
  returning id into rv;
  if p_review_status <> 'EXTRACTED' then
    perform tests.force_status('reviews', rv, p_review_status::text);
  end if;
  return rv;
end $$;

create or replace function tests.make_claim(
  p_review uuid,
  p_type claim_type default 'OPINION',
  p_dimension claim_dimension default 'RIDE',
  p_polarity claim_polarity default 'POS',
  p_approved boolean default true,
  p_with_evidence boolean default true)
returns uuid language plpgsql as $$
declare c uuid;
begin
  insert into claims (review_id, dimension, polarity, intensity, claim_type, paraphrase_ko)
  values (p_review, p_dimension,
          case when p_type = 'FACT' then null else p_polarity end,
          2, p_type, 'SYNTHETIC 가상 리뷰어는 이 항목을 평가한다.')
  returning id into c;
  if p_with_evidence then
    insert into claim_evidence (claim_id, source_id, locator_type, locator_value)
    select c, r.source_id, 'PARAGRAPH', tests.rand() from reviews r where r.id = p_review;
  end if;
  if p_approved then
    perform tests.force_status('claims', c, 'APPROVED');
  end if;
  return c;
end $$;

create or replace function tests.verify_claim(p_claim uuid, p_result verification_result) returns void
language sql as $$
  insert into claim_verifications (claim_id, method, result) values (p_claim, 'HUMAN', p_result)
$$;

create or replace function tests.make_kr_trim(p_generation uuid, p_verified_at timestamptz default now())
returns uuid language sql as $$
  insert into trims (generation_id, market_code, name, verified_at)
  values (p_generation, 'KR', 'SYNTHETIC KR trim ' || tests.rand(), p_verified_at)
  returning id
$$;

-- A WriterOutput body (00 D-24) citing the given claims.
create or replace function tests.body_for(p_claims uuid[], p_with_kr_delta boolean default true)
returns jsonb language sql as $$
  select jsonb_build_object('sections',
    jsonb_build_array(jsonb_build_object(
      'section_key', 'summary', 'text', 'SYNTHETIC 요약 문장이다.',
      'claim_ids', to_jsonb(p_claims), 'trim_ids', '[]'::jsonb))
    || case when p_with_kr_delta then jsonb_build_array(jsonb_build_object(
         'section_key', 'kr_delta', 'text', 'SYNTHETIC 한국 트림 차이 문장이다.',
         'claim_ids', to_jsonb(p_claims), 'trim_ids', '[]'::jsonb))
       else '[]'::jsonb end)
$$;

-- Gate fixture: one generation that passes every check of publish_gate_report().
-- 8 publishers (D-09) across KR/US, each review MAPPED with one APPROVED OPINION
-- and one VERIFIED FACT claim (D-10), one fresh active KR trim, a VEHICLE_HUB
-- content in SCHEDULED citing two claims, with a kr_delta section and a valid
-- APPROVE for its current hash. Returns the content id.
create or replace function tests.make_publishable_content(p_admin uuid) returns uuid
language plpgsql as $$
declare
  g uuid := tests.make_generation();
  rv uuid;
  c uuid;
  f uuid;
  used uuid[] := '{}';
  ct uuid;
begin
  for i in 1..8 loop
    rv := tests.make_review(g, 'SYNTHETIC Publisher ' || i, case when i % 2 = 0 then 'KR' else 'US' end);
    c := tests.make_claim(rv, 'OPINION', 'RIDE', 'POS');
    f := tests.make_claim(rv, 'FACT', 'POWERTRAIN');
    perform tests.verify_claim(f, 'VERIFIED');
    if i <= 2 then used := used || c; end if;
  end loop;
  perform tests.make_kr_trim(g);

  insert into contents (page_type, generation_ids, slug, canonical_path, body)
  values ('VEHICLE_HUB', array[g], 'syn-' || tests.rand(), '/syn/' || tests.rand(), tests.body_for(used))
  returning id into ct;
  insert into content_claims (content_id, claim_id, section_key, ordinal)
  select ct, u, 'summary', row_number() over () from unnest(used) u;
  perform tests.force_status('contents', ct, 'SCHEDULED');
  insert into approvals (entity_type, entity_id, stage, decision, actor_user_id, entity_version, entity_hash)
  values ('content', ct, 'REVIEW_REQUIRED', 'APPROVE', p_admin, 1, content_hash(ct));
  return ct;
end $$;

create or replace function tests.gate_check(p_content uuid, p_key text) returns jsonb
language sql as $$
  select x from jsonb_array_elements(publish_gate_report(p_content) -> 'checks') x
  where x ->> 'key' = p_key
  limit 1
$$;

select plan(1);
select pass('test helpers loaded');
select * from finish();
