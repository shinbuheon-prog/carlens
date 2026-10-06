-- M28 (track G · G1-5a, 00 D-117 PUBLIC_SOURCE_LIST, 2026-10-06): the public "참고한 출처" list.
--   A review source is public only when a person confirmed its rights as LINK_ONLY or LICENSED (status past NEW, not
--   ARCHIVED) and its link passed the weekly liveness check (D-112): checked at least once and the latest outcome is
--   not FAILED. UNVERIFIED (the site refused an automated check) counts as passed, the same reading as the D-112 badge.
--   Columns are limited to D-117: publisher, title, country, date, original link, related generation. No checker names,
--   no internal status, no RESTRICTED source. Setting a source to RESTRICTED removes it at once (the view is live).
--   The weekly check now also covers review sources (kind REVIEW_SOURCE).

alter table source_link_checks drop constraint source_link_checks_kinds_check;
alter table source_link_checks add constraint source_link_checks_kinds_check
  check (kinds <@ array['PRICE', 'SPECS', 'PHOTO_SOURCE', 'PHOTO_LICENSE', 'REVIEW_SOURCE'] and cardinality(kinds) > 0);

create view v_public_sources as
with latest as (
  select distinct on (url) url, outcome from source_link_checks order by url, checked_at desc
)
select s.publisher, s.title, s.country_code, s.published_at::date as published_on, s.canonical_url as url,
       g.slug as generation_slug
from sources s
join latest l on l.url = s.canonical_url and l.outcome <> 'FAILED'
left join lateral (
  select gg.slug from reviews r join generations gg on gg.id = r.generation_id
  where r.source_id = s.id and gg.listed_at is not null limit 1
) rg on true
left join generations gm on gm.slug = s.metadata->>'generation_slug' and gm.listed_at is not null
cross join lateral (select coalesce(rg.slug, gm.slug) as slug) g
where s.source_type <> 'OFFICIAL'
  and s.status not in ('NEW', 'ARCHIVED')
  and s.rights_status in ('LINK_ONLY', 'LICENSED');

grant select on v_public_sources to anon, authenticated;
