-- M10: votes view + public v_* views (02 §4; 00 C-05, C-14, D-05, D-06).
-- v_* views run with the owner's rights (no security_invoker) so anon can read
-- them without any table grant. They expose only generations linked to PUBLISHED
-- contents. Preview variants (C-06) are added with the preview route (Session 7).

-- 00 D-06: round the stored index to 2 decimals (numeric, half away from zero),
-- then apply DISAGREEMENT_GRADES. Codes from D-05.
create or replace function disagreement_grade(p_index numeric) returns text
language sql immutable as $$
  select case
    when p_index is null then null
    when round(p_index, 2) <= 0.33 then 'AGREEMENT'
    when round(p_index, 2) <= 0.66 then 'SOME_DISAGREEMENT'
    else 'DISAGREEMENT'
  end
$$;

-- 02 §4 / 00 VOTE_RULE: one vote per review × dimension = majority polarity of
-- its APPROVED claims; any tie for the top count is NEU. Claims without polarity
-- (FACT) do not vote. applicability comes from the review trim's single CONFIRMED
-- mapping (C-14); NULL when there is none.
create view review_dimension_votes as
with counts as (
  select c.review_id,
         c.dimension,
         count(*) filter (where c.polarity = 'POS') as pos,
         count(*) filter (where c.polarity = 'NEU') as neu,
         count(*) filter (where c.polarity = 'NEG') as neg,
         array_agg(c.id order by c.id) as claim_ids
  from claims c
  where c.status = 'APPROVED' and c.polarity is not null
  group by c.review_id, c.dimension
)
select r.id as review_id,
       r.generation_id,
       k.dimension,
       (case
          when k.pos > k.neu and k.pos > k.neg then 'POS'
          when k.neg > k.pos and k.neg > k.neu then 'NEG'
          else 'NEU'
        end)::claim_polarity as polarity,
       tmd.applicability,
       k.claim_ids
from counts k
join reviews r on r.id = k.review_id
left join trim_mappings tm
  on tm.review_trim_id = r.reviewed_trim_id and tm.status = 'CONFIRMED'
left join trim_mapping_dimensions tmd
  on tmd.mapping_id = tm.id and tmd.dimension = k.dimension;

revoke all on review_dimension_votes from anon;

create view published_generations as
select distinct unnest(c.generation_ids) as generation_id
from contents c
where c.status = 'PUBLISHED';

revoke all on published_generations from anon, authenticated;

create view v_consensus_latest as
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
       s.algorithm_version
from consensus_snapshots s
join generations g on g.id = s.generation_id
where s.is_latest
  and s.generation_id in (select generation_id from published_generations);

create view v_vehicle_hub as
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
                  'trim_id', t.id,
                  'name', t.name,
                  'powertrain', t.powertrain,
                  'drivetrain', t.drivetrain,
                  'price', p.price,
                  'currency', p.currency,
                  'valid_from', p.valid_from,
                  'verified_at', t.verified_at,
                  'official_source_url', os.canonical_url)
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
                  'dimension', cl.dimension,
                  'scope', cl.scope,
                  'review_count', cl.review_count,
                  'pos', cl.pos,
                  'neu', cl.neu,
                  'neg', cl.neg,
                  'disagreement_index', cl.disagreement_index,
                  'grade', cl.grade,
                  'insufficient', cl.insufficient,
                  'source_count', cl.source_count,
                  'as_of', cl.as_of)
                order by cl.scope, cl.dimension)
         from v_consensus_latest cl
         where cl.generation_id = g.id
       ), '[]'::jsonb) as consensus,
       coalesce((
         select jsonb_agg(g2.slug order by g2.slug)
         from generations g2
         join vehicles v2 on v2.id = g2.vehicle_id
         where v2.segment_id = v.segment_id
           and g2.id <> g.id
           and g2.id in (select generation_id from published_generations)
       ), '[]'::jsonb) as competitor_slugs
from generations g
join vehicles v on v.id = g.vehicle_id
join brands b on b.id = v.brand_id
left join segments sg on sg.id = v.segment_id
where g.id in (select generation_id from published_generations);

-- Canonical pairs only (a.slug < b.slug, 00 COMPARE_CANONICAL); the API normalises order.
create view v_compare as
with pairs as (
  select ga.id as a_id, ga.slug as a_slug, gb.id as b_id, gb.slug as b_slug
  from generations ga
  join generations gb on ga.slug < gb.slug
  where ga.id in (select generation_id from published_generations)
    and gb.id in (select generation_id from published_generations)
),
dims as (
  select distinct p.a_id, p.b_id, cl.dimension, cl.scope
  from pairs p
  join v_consensus_latest cl on cl.generation_id in (p.a_id, p.b_id)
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
left join v_consensus_latest a
  on a.generation_id = p.a_id and a.dimension = d.dimension and a.scope = d.scope
left join v_consensus_latest b
  on b.generation_id = p.b_id and b.dimension = d.dimension and b.scope = d.scope;

-- Evidence drawer. No original_excerpt / excerpt (05 §1). Excludes sources whose
-- rights are UNKNOWN or RESTRICTED (05 §1) and FACT claims whose latest
-- verification is CONFLICT (05 §2).
create view v_claim_public as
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
  and r.generation_id in (select generation_id from published_generations)
  and coalesce((
        select cv.result from claim_verifications cv
        where cv.claim_id = c.id
        order by cv.verified_at desc
        limit 1), 'VERIFIED') <> 'CONFLICT';

grant select on v_consensus_latest, v_vehicle_hub, v_compare, v_claim_public to anon, authenticated;
