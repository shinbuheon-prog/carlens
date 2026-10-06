-- M30 (00 D-119): an UNKNOWN mapping has no Korean trim; every other relation names one. Trim deltas list UNKNOWN rows
-- with an empty Korean trim so pages and the Writer state that the reviewed trim is not known (gate KR_DELTA already
-- treats every non-SAME relation as needing the kr_delta section).
alter table trim_mappings add constraint trim_mappings_kr_trim_unless_unknown
  check ((equivalence = 'UNKNOWN') = (kr_trim_id is null));

create or replace view v_trim_deltas_preview as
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
left join trims kt on kt.id = tm.kr_trim_id
where r.status = 'MAPPED'
  and tm.equivalence <> 'SAME';
