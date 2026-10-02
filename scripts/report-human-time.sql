-- V1 KPI "차량 1대당 사람 시간" (01 §6, 00 HUMAN_TIME_METHOD D-78). Read-only: SELECT only, writes nothing.
-- Run on the remote DB by a person (Supabase SQL editor, or psql -f). Edit the values in `params` if needed.
--
-- Method: HUMAN rows of workflow_runs (actor_user_id set) are grouped per person into work sessions; a gap longer
-- than gap_minutes starts a new session. Each action is credited with the time since the previous action in the same
-- session; the first action of a session is credited with first_action_minutes (reading time). Each action is
-- attributed to a generation through its entity (claim -> review, review, source -> its reviews, content ->
-- generation_ids split equally). Actions that do not resolve to a generation are reported as "(미분류)".
-- Not covered (no HUMAN workflow_runs row is written for them in V1): trim edits, price rows, FACT verification
-- forms, reading time outside the admin screens. The number is a lower bound.
with params as (
  select interval '15 minutes' as gap,              -- longer pause = new session
         interval '2 minutes'  as first_action,     -- credit for the first action of a session
         now() - interval '14 days' as since        -- reporting window start
),
runs as (
  select w.id, w.actor_user_id, w.started_at, w.job_type, w.entity_type, w.entity_id,
         lag(w.started_at) over (partition by w.actor_user_id order by w.started_at, w.id) as prev_at
  from workflow_runs w, params p
  where w.actor_type = 'HUMAN' and w.actor_user_id is not null and w.started_at >= p.since
),
credited as (
  select r.*,
         case when r.prev_at is null or r.started_at - r.prev_at > p.gap then p.first_action
              else r.started_at - r.prev_at end as spent
  from runs r, params p
),
-- entity -> generation(s); `share` splits one action across generations
attributed as (
  select c.id, c.spent, c.actor_user_id, g.generation_id, g.share
  from credited c
  cross join lateral (
    select rv.generation_id, 1.0::numeric as share
      from claims cl join reviews rv on rv.id = cl.review_id
      where c.entity_type = 'claim' and cl.id = c.entity_id
    union all
    select rv.generation_id, 1.0 from reviews rv where c.entity_type = 'review' and rv.id = c.entity_id
    union all
    select x.generation_id, 1.0 / count(*) over ()
      from (select distinct rv.generation_id from reviews rv where c.entity_type = 'source' and rv.source_id = c.entity_id and rv.generation_id is not null) x
    union all
    select gid, 1.0 / cardinality(ct.generation_ids)
      from contents ct, unnest(ct.generation_ids) gid
      where c.entity_type = 'content' and ct.id = c.entity_id
  ) g
  union all
  -- actions with no generation (e.g. a source with no review yet)
  select c.id, c.spent, c.actor_user_id, null, 1.0
  from credited c
  where not exists (
    select 1 from claims cl join reviews rv on rv.id = cl.review_id where c.entity_type = 'claim' and cl.id = c.entity_id and rv.generation_id is not null
    union all select 1 from reviews rv where c.entity_type = 'review' and rv.id = c.entity_id and rv.generation_id is not null
    union all select 1 from reviews rv where c.entity_type = 'source' and rv.source_id = c.entity_id and rv.generation_id is not null
    union all select 1 from contents ct where c.entity_type = 'content' and ct.id = c.entity_id
  )
)
select coalesce(gn.code, '(미분류)') as generation,
       coalesce(b.name || ' ' || v.model_name, '') as vehicle,
       count(distinct a.id) as human_actions,
       count(distinct a.actor_user_id) as people,
       round(extract(epoch from sum(a.spent * a.share)) / 3600.0, 2) as human_hours,
       case when gn.id is null then null when extract(epoch from sum(a.spent * a.share)) <= 4 * 3600 then 'OK (≤4h, 14일 목표)' else '초과 (>4h)' end as v1_target
from attributed a
left join generations gn on gn.id = a.generation_id
left join vehicles v on v.id = gn.vehicle_id
left join brands b on b.id = v.brand_id
group by gn.id, gn.code, b.name, v.model_name
order by (gn.id is null), human_hours desc;
