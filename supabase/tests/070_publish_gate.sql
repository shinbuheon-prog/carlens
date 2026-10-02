-- 2C: content_hash, check_publish_gate, publish_gate_report (02 §5; 00 C-03, D-09, D-10, D-25).
-- Ticket 02 (d)(f), release tests #3, #4, #13. Fixtures: tests.make_publishable_content().
begin;
select plan(29);

create temp table fx (k text primary key, v uuid);
insert into fx values ('admin', tests.create_user('ADMIN'));
create function pg_temp.f(p text) returns uuid language sql as $$ select v from fx where k = p $$;
create function pg_temp.fresh() returns uuid language sql as $$ select tests.make_publishable_content(pg_temp.f('admin')) $$;
create function pg_temp.publish(p uuid) returns text language sql as $$
  select tests.run_as('service_role', null, tests.transition_sql('content', p, 'PUBLISHED', 'SYSTEM'))
$$;

-- baseline fixture passes every check
insert into fx values ('ok', pg_temp.fresh());
select ok(check_publish_gate(pg_temp.f('ok')), 'fixture passes check_publish_gate');
select ok((publish_gate_report(pg_temp.f('ok')) ->> 'pre_approval_passed')::boolean, 'pre_approval_passed is true');
select is(pg_temp.publish(pg_temp.f('ok')), 'OK', 'SCHEDULED -> PUBLISHED by SYSTEM succeeds when the gate passes');
select is((select status::text from contents where id = pg_temp.f('ok')), 'PUBLISHED', 'content is PUBLISHED');

-- (f): a used claim has no evidence (fixture state, not a deletion after passing)
insert into fx values ('no_ev', pg_temp.fresh());
delete from claim_evidence where claim_id = (
  select claim_id from content_claims where content_id = pg_temp.f('no_ev') order by ordinal limit 1);
select ok(not check_publish_gate(pg_temp.f('no_ev')), '(f) gate is false when a used claim has no evidence');
select is(tests.gate_check(pg_temp.f('no_ev'), 'EVIDENCE') ->> 'reason', 'CLAIM_WITHOUT_EVIDENCE',
  '(f) publish_gate_report names the failing check');
select is(pg_temp.publish(pg_temp.f('no_ev')), 'PUBLISH_GATE_FAILED', '(f) PUBLISHED transition fails for a claim without evidence');

-- (d) / #4: body changes after approval -> hash mismatch
insert into fx values ('edited', pg_temp.fresh());
update contents set body = jsonb_set(body, '{sections,0,text}', '"SYNTHETIC 승인 후 수정된 문장이다."')
where id = pg_temp.f('edited');
select is(tests.gate_check(pg_temp.f('edited'), 'APPROVAL_HASH') ->> 'reason', 'HASH_MISMATCH',
  '#4 body edit after approval -> HASH_MISMATCH');
select ok((publish_gate_report(pg_temp.f('edited')) ->> 'pre_approval_passed')::boolean,
  'C-03: hash mismatch does not affect pre_approval_passed');
select is(pg_temp.publish(pg_temp.f('edited')), 'PUBLISH_GATE_FAILED', '(d) PUBLISHED fails after edit');

-- content APPROVED needs a matching approval (02 §5)
insert into fx values ('editor', tests.create_user('EDITOR'));
insert into fx values ('review_req', pg_temp.fresh());
select tests.force_status('contents', pg_temp.f('review_req'), 'REVIEW_REQUIRED');
update contents set title = 'SYNTHETIC title' where id = pg_temp.f('review_req');  -- not hashed
update content_claims set ordinal = 99 where content_id = pg_temp.f('review_req')
  and claim_id = (select claim_id from content_claims where content_id = pg_temp.f('review_req') order by ordinal limit 1);
select is(
  tests.run_as('authenticated', pg_temp.f('editor'),
    tests.transition_sql('content', pg_temp.f('review_req'), 'APPROVED', 'HUMAN', pg_temp.f('editor'))),
  'VALID_APPROVAL_NOT_FOUND', 'content_claims change after approval -> VALID_APPROVAL_NOT_FOUND');
insert into approvals (entity_type, entity_id, stage, decision, actor_user_id, entity_version, entity_hash)
values ('content', pg_temp.f('review_req'), 'REVIEW_REQUIRED', 'APPROVE', pg_temp.f('admin'), 1,
        content_hash(pg_temp.f('review_req')));
-- make the new approval the latest one
update approvals set created_at = now() + interval '1 second'
where entity_id = pg_temp.f('review_req') and entity_hash = content_hash(pg_temp.f('review_req'));
select is(
  tests.run_as('authenticated', pg_temp.f('editor'),
    tests.transition_sql('content', pg_temp.f('review_req'), 'APPROVED', 'HUMAN', pg_temp.f('editor'))),
  'OK', 'HUMAN + approval with the current hash -> APPROVED');

-- D-09: independent sources counted by distinct lower(btrim(publisher))
insert into fx values ('dup_pub', pg_temp.fresh());
update sources set publisher = '  synthetic publisher 1  '
where id in (select r.source_id from reviews r
             join contents c on r.generation_id = any (c.generation_ids)
             where c.id = pg_temp.f('dup_pub'))
  and publisher = 'SYNTHETIC Publisher 2';
select is(tests.gate_check(pg_temp.f('dup_pub'), 'INDEPENDENT_SOURCES') ->> 'actual', '7',
  'D-09: same publisher after lower/btrim counts once');
select ok(not check_publish_gate(pg_temp.f('dup_pub')), 'D-09: 7 independent publishers < 8 fails');

-- D-09: OFFICIAL sources and RIGHTS
insert into fx values ('official', pg_temp.fresh());
update sources set source_type = 'OFFICIAL'
where id in (select r.source_id from reviews r join contents c on r.generation_id = any (c.generation_ids)
             where c.id = pg_temp.f('official'))
  and publisher = 'SYNTHETIC Publisher 8';
select is(tests.gate_check(pg_temp.f('official'), 'INDEPENDENT_SOURCES') ->> 'actual', '7',
  'D-09: OFFICIAL sources are not counted');

-- D-10: FACT ratio uses the latest verification; CONFLICT/UNVERIFIABLE stay in the denominator
insert into fx values ('fact', pg_temp.fresh());
select tests.verify_claim(cl.id, 'CONFLICT')
from claims cl join reviews r on r.id = cl.review_id join contents c on r.generation_id = any (c.generation_ids)
where c.id = pg_temp.f('fact') and cl.claim_type = 'FACT'
  and r.id in (select r2.id from reviews r2 join contents c2 on r2.generation_id = any (c2.generation_ids)
               where c2.id = pg_temp.f('fact') order by r2.id limit 3);
update claim_verifications set verified_at = now() + interval '1 second' where result = 'CONFLICT';
select is((tests.gate_check(pg_temp.f('fact'), 'FACT_VERIFIED') ->> 'actual')::numeric, 0.625,
  'D-10: latest CONFLICT on 3 of 8 FACT claims -> 5/8');
select ok(not check_publish_gate(pg_temp.f('fact')), 'D-10: 0.625 < 0.70 fails');

-- D-25: empty sets fail with EMPTY_SET
insert into fx values ('no_fact', pg_temp.fresh());
select tests.force_status('claims', cl.id, 'REJECTED')
from claims cl join reviews r on r.id = cl.review_id join contents c on r.generation_id = any (c.generation_ids)
where c.id = pg_temp.f('no_fact') and cl.claim_type = 'FACT';
select is((select (x ->> 'passed') || '/' || (x ->> 'reason') from tests.gate_check(pg_temp.f('no_fact'), 'FACT_VERIFIED') x), 'false/EMPTY_SET',
  'D-25: no APPROVED FACT claim -> EMPTY_SET');

insert into fx values ('no_trim', pg_temp.fresh());
update trims set active = false
where generation_id = (select generation_ids[1] from contents where id = pg_temp.f('no_trim'));
select is((select (x ->> 'passed') || '/' || (x ->> 'reason') from tests.gate_check(pg_temp.f('no_trim'), 'FRESHNESS') x), 'false/EMPTY_SET',
  'D-25: no active KR trim -> EMPTY_SET');

insert into fx values ('no_claims', pg_temp.fresh());
delete from content_claims where content_id = pg_temp.f('no_claims');
select is((select (x ->> 'passed') || '/' || (x ->> 'reason') from tests.gate_check(pg_temp.f('no_claims'), 'CLAIMS_APPROVED') x), 'false/EMPTY_SET',
  'D-25: no content_claims -> EMPTY_SET');

insert into fx values ('no_reviews', pg_temp.fresh());
select tests.force_status('sources', r.source_id, 'ARCHIVED')
from reviews r join contents c on r.generation_id = any (c.generation_ids)
where c.id = pg_temp.f('no_reviews');
select is((select (x ->> 'passed') || '/' || (x ->> 'reason') from tests.gate_check(pg_temp.f('no_reviews'), 'MAPPING') x), 'false/EMPTY_SET',
  'D-25 / C-10: all reviews from ARCHIVED sources -> EMPTY_SET');

-- #13: the SAME content passes the gate, then a used claim's claim_evidence is deleted
insert into fx values ('ev_removed', pg_temp.fresh());
select ok(check_publish_gate(pg_temp.f('ev_removed')), '#13 before: content with evidence passes the gate');
select lives_ok(
  format($$delete from claim_evidence where claim_id = (
             select claim_id from content_claims where content_id = %L order by ordinal limit 1)$$,
         pg_temp.f('ev_removed')),
  '#13 claim_evidence of a used claim can be deleted (deletion is not blocked; the gate must catch it)');
select ok(not check_publish_gate(pg_temp.f('ev_removed')), '#13 after deletion: gate is false');
select is(tests.gate_check(pg_temp.f('ev_removed'), 'EVIDENCE') ->> 'reason', 'CLAIM_WITHOUT_EVIDENCE',
  '#13 report reason CLAIM_WITHOUT_EVIDENCE');
select is(pg_temp.publish(pg_temp.f('ev_removed')), 'PUBLISH_GATE_FAILED', '#13 PUBLISHED transition fails');
select is((select status::text from contents where id = pg_temp.f('ev_removed')), 'SCHEDULED',
  '#13 content stays SCHEDULED');

-- #3: in a PUBLISHED generation, an APPROVED claim without evidence is never public
-- (approval itself is blocked by transition(), 030 #10-11; here the state is forced)
insert into fx values ('pub_gen', (select generation_ids[1] from contents where id = pg_temp.f('ok')));
insert into fx values ('noev_claim', tests.make_claim(
  (select r.id from reviews r where r.generation_id = pg_temp.f('pub_gen') limit 1),
  'OPINION', 'NVH', 'NEG', p_approved => true, p_with_evidence => false));
select ok((select count(*) from v_claim_public where generation_id = pg_temp.f('pub_gen')) > 0,
  '#3 control: evidence-backed claims of the PUBLISHED generation are public');
select is((select count(*)::int from v_claim_public where claim_id = pg_temp.f('noev_claim')), 0,
  '#3 an APPROVED claim without claim_evidence is not in v_claim_public');

select * from finish();
rollback;
