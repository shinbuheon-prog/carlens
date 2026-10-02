-- M15 (Session 7): views the public pages need, and the preview variants (00 C-06).
--   v_consensus_latest      + trim_split (appended column; D-21 "트림 차이로 설명되는 이견" on global-reviews)
--   v_published_contents    PUBLISHED contents only: what the public site may render and list in the sitemap
--   v_trim_deltas           confirmed non-SAME mappings ("리뷰 차량 vs 한국 판매 트림", 04 §1 KR delta box)
--   v_*_preview             same data without the "PUBLISHED generations" filter, for a server that has verified a
--                           preview token (D-19). service_role only: anon and authenticated cannot read them.
-- All views run with the owner's rights (like 0010), so anon needs no table grant.

create or replace view v_consensus_latest as
select s.generation_id,
       g.slug as generation_slug,
       s.dimension,
       s.scope,
       s.as_of,
       s.review_count,
       s.pos,
       s.neu,
       s.neg,
       s.disagreement_index,
       disagreement_grade(s.disagreement_index) as grade,
       s.review_count < (select value::int from app_config where key = 'MIN_REVIEWS_FOR_DISPLAY')
         as insufficient,
       coalesce(cardinality(s.source_ids), 0) as source_count,
       s.algorithm_version,
       s.trim_split
from consensus_snapshots s
join generations g on g.id = s.generation_id
where s.is_latest
  and s.generation_id in (select generation_id from published_generations);

create view v_published_contents as
select c.id as content_id,
       c.page_type,
       c.canonical_path,
       c.slug,
       c.title,
       c.locale,
       c.version,
       c.published_at,
       c.updated_at,
       c.body,
       array(select g.slug from unnest(c.generation_ids) with ordinality u(id, ord)
             join generations g on g.id = u.id order by u.ord) as generation_slugs
from contents c
where c.status = 'PUBLISHED';

create view v_trim_deltas_preview as
select distinct g.id as generation_id,
       g.slug as generation_slug,
       rt.name as review_trim_name,
       rt.market_code as review_market_code,
       kt.name as kr_trim_name,
       tm.equivalence,
       tm.delta_notes
from reviews r
join generations g on g.id = r.generation_id
join trims rt on rt.id = r.reviewed_trim_id
join trim_mappings tm on tm.review_trim_id = rt.id and tm.status = 'CONFIRMED'
join trims kt on kt.id = tm.kr_trim_id
where r.status = 'MAPPED'
  and tm.equivalence <> 'SAME';

create view v_trim_deltas as
select generation_slug, review_trim_name, review_market_code, kr_trim_name, equivalence, delta_notes
from v_trim_deltas_preview
where generation_id in (select generation_id from published_generations);

create view v_consensus_latest_preview as
select s.generation_id,
       g.slug as generation_slug,
       s.dimension,
       s.scope,
       s.as_of,
       s.review_count,
       s.pos,
       s.neu,
       s.neg,
       s.disagreement_index,
       disagreement_grade(s.disagreement_index) as grade,
       s.review_count < (select value::int from app_config where key = 'MIN_REVIEWS_FOR_DISPLAY')
         as insufficient,
       coalesce(cardinality(s.source_ids), 0) as source_count,
       s.algorithm_version,
       s.trim_split
from consensus_snapshots s
join generations g on g.id = s.generation_id
where s.is_latest;

create view v_vehicle_hub_preview as
select g.id as generation_id,
       g.slug as generation_slug,
       g.code as generation_code,
       g.kr_launch_date,
       b.slug as brand_slug,
       b.name as brand_name,
       b.name_ko as brand_name_ko,
       v.slug as model_slug,
       v.model_name,
       v.model_name_ko,
       sg.code as segment_code,
       coalesce((
         select jsonb_agg(jsonb_build_object(
                  'trim_id', t.id, 'name', t.name, 'powertrain', t.powertrain, 'drivetrain', t.drivetrain,
                  'price', p.price, 'currency', p.currency, 'valid_from', p.valid_from,
                  'verified_at', t.verified_at, 'official_source_url', os.canonical_url)
                order by t.name)
         from trims t
         left join lateral (
           select ph.price, ph.currency, ph.valid_from
           from trim_price_history ph
           where ph.trim_id = t.id and ph.valid_to is null
           order by ph.valid_from desc
           limit 1) p on true
         left join sources os on os.id = t.official_source_id
         where t.generation_id = g.id and t.market_code = 'KR' and t.active
       ), '[]'::jsonb) as kr_trims,
       coalesce((
         select jsonb_agg(jsonb_build_object(
                  'dimension', cl.dimension, 'scope', cl.scope, 'review_count', cl.review_count,
                  'pos', cl.pos, 'neu', cl.neu, 'neg', cl.neg, 'disagreement_index', cl.disagreement_index,
                  'grade', cl.grade, 'insufficient', cl.insufficient, 'source_count', cl.source_count, 'as_of', cl.as_of)
                order by cl.scope, cl.dimension)
         from v_consensus_latest_preview cl
         where cl.generation_id = g.id
       ), '[]'::jsonb) as consensus,
       coalesce((
         select jsonb_agg(g2.slug order by g2.slug)
         from generations g2
         join vehicles v2 on v2.id = g2.vehicle_id
         where v2.segment_id = v.segment_id and g2.id <> g.id
       ), '[]'::jsonb) as competitor_slugs
from generations g
join vehicles v on v.id = g.vehicle_id
join brands b on b.id = v.brand_id
left join segments sg on sg.id = v.segment_id;

create view v_compare_preview as
with pairs as (
  select ga.id as a_id, ga.slug as a_slug, gb.id as b_id, gb.slug as b_slug
  from generations ga
  join generations gb on ga.slug < gb.slug
),
dims as (
  select distinct p.a_id, p.b_id, cl.dimension, cl.scope
  from pairs p
  join v_consensus_latest_preview cl on cl.generation_id in (p.a_id, p.b_id)
)
select p.a_slug as generation_a_slug,
       p.b_slug as generation_b_slug,
       d.dimension,
       d.scope,
       a.review_count as a_review_count, a.pos as a_pos, a.neu as a_neu, a.neg as a_neg,
       a.disagreement_index as a_disagreement_index, a.grade as a_grade,
       a.insufficient as a_insufficient, a.source_count as a_source_count, a.as_of as a_as_of,
       b.review_count as b_review_count, b.pos as b_pos, b.neu as b_neu, b.neg as b_neg,
       b.disagreement_index as b_disagreement_index, b.grade as b_grade,
       b.insufficient as b_insufficient, b.source_count as b_source_count, b.as_of as b_as_of
from pairs p
join dims d on d.a_id = p.a_id and d.b_id = p.b_id
left join v_consensus_latest_preview a
  on a.generation_id = p.a_id and a.dimension = d.dimension and a.scope = d.scope
left join v_consensus_latest_preview b
  on b.generation_id = p.b_id and b.dimension = d.dimension and b.scope = d.scope;

create view v_claim_public_preview as
select c.id as claim_id,
       r.generation_id,
       g.slug as generation_slug,
       c.dimension,
       c.polarity,
       c.intensity,
       c.claim_type,
       c.paraphrase_ko,
       c.trim_dependent,
       r.market_code as review_market_code,
       rt.name as reviewed_trim_name,
       tm.equivalence as mapping_equivalence,
       e.locator_type,
       e.locator_value,
       e.evidence_url,
       s.source_type,
       s.publisher,
       s.country_code,
       s.published_at,
       s.canonical_url
from claims c
join reviews r on r.id = c.review_id
join generations g on g.id = r.generation_id
join claim_evidence e on e.claim_id = c.id
join sources s on s.id = e.source_id
left join trims rt on rt.id = r.reviewed_trim_id
left join trim_mappings tm on tm.review_trim_id = r.reviewed_trim_id and tm.status = 'CONFIRMED'
where c.status = 'APPROVED'
  and s.rights_status not in ('UNKNOWN', 'RESTRICTED')
  and coalesce((
        select cv.result from claim_verifications cv
        where cv.claim_id = c.id
        order by cv.verified_at desc
        limit 1), 'VERIFIED') <> 'CONFLICT';

revoke all on v_published_contents, v_trim_deltas, v_trim_deltas_preview, v_consensus_latest_preview,
              v_vehicle_hub_preview, v_compare_preview, v_claim_public_preview from public, anon, authenticated;
grant select on v_published_contents, v_trim_deltas to anon, authenticated;
grant select on v_consensus_latest to anon, authenticated;
grant select on v_trim_deltas_preview, v_consensus_latest_preview, v_vehicle_hub_preview,
                v_compare_preview, v_claim_public_preview to service_role;
