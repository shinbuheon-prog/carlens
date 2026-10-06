-- M27 (track G · G2-2, 2026-10-06): public read of the official price history (0026 keeps every row).
--   Same scope as the browse hub: listed generations, KR trims that are active and verified. One row per price period
--   with its source and check date; no forecast, no "best time to buy" — the page only lists what the official lists said.
create view v_price_history as
select g.slug as generation_slug, t.id as trim_id, t.name as trim_name,
       ph.price, ph.currency, ph.valid_from, ph.valid_to, ph.vat_status, ph.verified_at,
       coalesce(ps.canonical_url, ts.canonical_url) as official_source_url
from trim_price_history ph
join trims t on t.id = ph.trim_id
join generations g on g.id = t.generation_id
left join sources ps on ps.id = ph.source_id
left join sources ts on ts.id = t.official_source_id
where g.listed_at is not null and t.market_code = 'KR' and t.active and t.verified_at is not null;

grant select on v_price_history to anon, authenticated;
