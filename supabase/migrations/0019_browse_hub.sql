-- M19 (Phase 2 / S13): browse hub data for listed generations (04 §1 "차량 허브 상단", 00 D-81·D-88).
--   v_browse_hub   one row per listed generation: names, tier, verified KR trims with their current price and the official
--                  price-list URL, the review-intelligence flag. Owner rights like 0010/0015/0018; anon reads the view only.
--   garage_add / garage_remove / garage_list are NOT database functions: the garage is written by the server with the
--   service role (D-85), so no new SECURITY DEFINER surface is added here.

create view v_browse_hub as
select g.id as generation_id,
       g.slug as generation_slug,
       g.code as generation_code,
       g.start_year,
       g.kr_launch_date,
       b.slug as brand_slug, b.name as brand_name, b.name_ko as brand_name_ko,
       v.slug as model_slug, v.model_name, v.model_name_ko,
       s.code as segment_code, s.name_ko as segment_name_ko, s.body_type,
       v.tier,
       g.id in (select generation_id from published_generations) as has_review_intelligence,
       coalesce((
         select jsonb_agg(jsonb_build_object(
                  'trim_id', p.trim_id, 'name', p.trim_name, 'drivetrain', p.drivetrain, 'fuel', p.powertrain ->> 'fuel',
                  'price', p.price, 'currency', p.currency, 'valid_from', p.valid_from, 'verified_at', p.verified_at,
                  'official_source_url', src.canonical_url)
                order by p.price, p.trim_name)
         from browse_current_prices p
         join trims t on t.id = p.trim_id
         left join sources src on src.id = t.official_source_id
         where p.generation_id = g.id), '[]'::jsonb) as kr_trims
from generations g
join vehicles v on v.id = g.vehicle_id
join brands b on b.id = v.brand_id
left join segments s on s.id = v.segment_id
where g.listed_at is not null;

grant select on v_browse_hub to anon, authenticated;
