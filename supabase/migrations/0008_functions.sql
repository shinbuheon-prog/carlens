-- M8: content_hash(), transition() (02 §5; 00 "Session 0 결정" C-01, C-13, D-08, D-22, D-23, D-24,
-- TRANSITION_IMPLEMENTATION). Error messages equal the API error codes (03 §1).

-- 02 §5: sha256(canonical jsonb(body) || sorted content_claims || version).
-- jsonb::text is canonical (keys are stored sorted, whitespace normalised).
create or replace function content_hash(p_content_id uuid) returns text
language sql stable security definer set search_path = public as $$
  select encode(sha256(convert_to(
           c.body::text
           || '|' || coalesce((
                select string_agg(
                         cc.claim_id::text || ':' || cc.section_key || ':' || coalesce(cc.ordinal::text, ''),
                         ',' order by cc.claim_id, cc.section_key, cc.ordinal)
                from content_claims cc
                where cc.content_id = c.id), '')
           || '|' || c.version::text,
         'UTF8')), 'hex')
  from contents c
  where c.id = p_content_id
$$;

-- transition(): the only way to change status on sources / reviews / claims / contents.
-- Check order (00 TRANSITION_IMPLEMENTATION), first failure wins:
--   ① caller check            -> FORBIDDEN                (D-22)
--   ② non-HUMAN to APPROVED   -> HUMAN_APPROVAL_REQUIRED  (C-01)
--   ③ state_transitions table -> TRANSITION_NOT_ALLOWED
--   ④ evidence / approvals    -> VALIDATION_FAILED (claim evidence, D-08)
--                                VALID_APPROVAL_NOT_FOUND (content hash)
--   ⑤ publish gate            -> PUBLISH_GATE_FAILED
-- Denied attempts raise; the server wrapper records DENIED in workflow_runs (C-13).
create or replace function transition(
  p_entity_type text,
  p_entity_id uuid,
  p_to_state text,
  p_actor actor_type,
  p_actor_user_id uuid default null,
  p_note text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_caller text := coalesce(auth.role(), '');
  v_uid uuid := auth.uid();
  v_role app_role;
  v_table text;
  v_enum text;
  v_from text;
  v_hash text;
  v_decision approval_decision;
  v_approved_hash text;
  v_run uuid;
begin
  case p_entity_type
    when 'source'  then v_table := 'sources';  v_enum := 'source_status';
    when 'review'  then v_table := 'reviews';  v_enum := 'review_status';
    when 'claim'   then v_table := 'claims';   v_enum := 'claim_status';
    when 'content' then v_table := 'contents'; v_enum := 'content_status';
    else raise exception 'VALIDATION_FAILED' using detail = format('unknown entity_type %s', p_entity_type);
  end case;

  -- ① caller check (D-22)
  if p_actor = 'HUMAN' then
    if v_caller <> 'authenticated' or v_uid is null or p_actor_user_id is null
       or v_uid <> p_actor_user_id then
      raise exception 'FORBIDDEN'
        using detail = 'HUMAN actor requires an authenticated caller whose auth.uid() equals actor_user_id';
    end if;
    select app_role into v_role from users where id = p_actor_user_id;
    if v_role is null or v_role not in ('ADMIN', 'EDITOR') then
      raise exception 'FORBIDDEN'
        using detail = 'HUMAN actor must exist in users with app_role ADMIN or EDITOR';
    end if;
  elsif v_caller <> 'service_role' then
    raise exception 'FORBIDDEN'
      using detail = format('%s actor is only allowed for service_role callers', p_actor);
  end if;

  -- ② only HUMAN can reach APPROVED (C-01)
  if p_to_state = 'APPROVED' and p_actor <> 'HUMAN' then
    raise exception 'HUMAN_APPROVAL_REQUIRED'
      using detail = format('%s cannot move %s to APPROVED', p_actor, p_entity_type);
  end if;

  execute format('select status::text from %I where id = $1 for update', v_table)
    into v_from using p_entity_id;
  if v_from is null then
    raise exception 'NOT_FOUND' using detail = format('%s %s', p_entity_type, p_entity_id);
  end if;

  -- ③ allowed transitions are defined only by state_transitions
  if not exists (
    select 1 from state_transitions
    where entity_type = p_entity_type and from_state = v_from
      and to_state = p_to_state and allowed_actor = p_actor
  ) then
    raise exception 'TRANSITION_NOT_ALLOWED'
      using detail = format('%s %s -> %s by %s', p_entity_type, v_from, p_to_state, p_actor);
  end if;

  -- ④ evidence (claims, D-08) / approval hash (contents, 02 §5)
  if p_entity_type = 'claim' and p_to_state = 'APPROVED'
     and not exists (select 1 from claim_evidence where claim_id = p_entity_id) then
    raise exception 'VALIDATION_FAILED'
      using detail = format('claim %s has no claim_evidence', p_entity_id);
  end if;

  if p_entity_type = 'content' and p_to_state = 'APPROVED' then
    v_hash := content_hash(p_entity_id);
    select decision, entity_hash into v_decision, v_approved_hash
    from approvals
    where entity_type = 'content' and entity_id = p_entity_id and stage = 'REVIEW_REQUIRED'
    order by created_at desc
    limit 1;
    if v_decision is distinct from 'APPROVE' or v_approved_hash is distinct from v_hash then
      raise exception 'VALID_APPROVAL_NOT_FOUND'
        using detail = format('no APPROVE for content %s with hash %s', p_entity_id, v_hash);
    end if;
  end if;

  -- ⑤ publish gate (defined in 0011_publish_gate.sql)
  -- nested IF: the gate call is only planned when a content goes to PUBLISHED
  if p_entity_type = 'content' and p_to_state = 'PUBLISHED' then
    if not check_publish_gate(p_entity_id) then
      raise exception 'PUBLISH_GATE_FAILED'
        using detail = publish_gate_report(p_entity_id)::text;
    end if;
  end if;

  perform set_config('carlens.in_transition', 'on', true);
  execute format('update %I set status = $1::%I where id = $2', v_table, v_enum)
    using p_to_state, p_entity_id;

  if p_entity_type = 'claim' then
    update claims
       set reviewed_by = coalesce(p_actor_user_id, reviewed_by),
           rejected_reason = case when p_to_state = 'REJECTED' then p_note else rejected_reason end
     where id = p_entity_id;
  elsif p_entity_type = 'content' then
    update contents
       set content_hash = case when p_to_state = 'APPROVED' then v_hash else content_hash end,
           reviewed_by = case when p_to_state = 'APPROVED' then p_actor_user_id else reviewed_by end,
           published_at = case when p_to_state = 'PUBLISHED' then now() else published_at end
     where id = p_entity_id;
  end if;
  perform set_config('carlens.in_transition', 'off', true);

  insert into workflow_runs (job_type, entity_type, entity_id, from_state, to_state,
                             actor_type, actor_user_id, status, ended_at, metrics)
  values ('TRANSITION', p_entity_type, p_entity_id, v_from, p_to_state,
          p_actor, p_actor_user_id, 'SUCCEEDED', now(),
          case when p_note is null then null else jsonb_build_object('note', p_note) end)
  returning id into v_run;

  return v_run;
end $$;

revoke all on function content_hash(uuid) from public, anon;
grant execute on function content_hash(uuid) to authenticated, service_role;
revoke all on function transition(text, uuid, text, actor_type, uuid, text) from public, anon;
grant execute on function transition(text, uuid, text, actor_type, uuid, text) to authenticated, service_role;
