-- M20 (Phase 2): D-90 VAT_STATEMENT_FOR_BROWSE_PRICES (docs/00).
--   trim_price_history.vat_status  INCLUDED_STATED = the official list states VAT is included (D-35, every row so far)
--                                   NOT_STATED      = official consumer price shown without a VAT statement (D-90)
--   Review-intelligence views (v_vehicle_hub, v_vehicle_hub_preview) keep using INCLUDED_STATED prices only.
--   Browse views carry vat_status so the page labels the price "공식 표시 가격(VAT 표기 없음)".
--   View bodies below are the 0010/0015/0018/0019 definitions (pg_get_viewdef) with only the marked change; columns are
--   appended, so CREATE OR REPLACE keeps grants and dependent objects.

alter table trim_price_history
  add column vat_status text not null default 'INCLUDED_STATED'
  check (vat_status in ('INCLUDED_STATED', 'NOT_STATED'));
comment on column trim_price_history.vat_status is 'D-35/D-90: INCLUDED_STATED | NOT_STATED (browse only, labelled)';

-- change: price only when VAT inclusion is stated
create or replace view v_vehicle_hub as
SELECT g.id AS generation_id,
    g.slug AS generation_slug,
    g.code AS generation_code,
    g.kr_launch_date,
    b.slug AS brand_slug,
    b.name AS brand_name,
    b.name_ko AS brand_name_ko,
    v.slug AS model_slug,
    v.model_name,
    v.model_name_ko,
    sg.code AS segment_code,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('trim_id', t.id, 'name', t.name, 'powertrain', t.powertrain, 'drivetrain', t.drivetrain, 'price', p.price, 'currency', p.currency, 'valid_from', p.valid_from, 'verified_at', t.verified_at, 'official_source_url', os.canonical_url) ORDER BY t.name) AS jsonb_agg
           FROM trims t
             LEFT JOIN LATERAL ( SELECT ph.price,
                    ph.currency,
                    ph.valid_from
                   FROM trim_price_history ph
                  WHERE ph.trim_id = t.id AND ph.valid_to IS NULL AND ph.vat_status = 'INCLUDED_STATED'::text
                  ORDER BY ph.valid_from DESC
                 LIMIT 1) p ON true
             LEFT JOIN sources os ON os.id = t.official_source_id
          WHERE t.generation_id = g.id AND t.market_code = 'KR'::bpchar AND t.active), '[]'::jsonb) AS kr_trims,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('dimension', cl.dimension, 'scope', cl.scope, 'review_count', cl.review_count, 'pos', cl.pos, 'neu', cl.neu, 'neg', cl.neg, 'disagreement_index', cl.disagreement_index, 'grade', cl.grade, 'insufficient', cl.insufficient, 'source_count', cl.source_count, 'as_of', cl.as_of) ORDER BY cl.scope, cl.dimension) AS jsonb_agg
           FROM v_consensus_latest cl
          WHERE cl.generation_id = g.id), '[]'::jsonb) AS consensus,
    COALESCE(( SELECT jsonb_agg(g2.slug ORDER BY g2.slug) AS jsonb_agg
           FROM generations g2
             JOIN vehicles v2 ON v2.id = g2.vehicle_id
          WHERE v2.segment_id = v.segment_id AND g2.id <> g.id AND (g2.id IN ( SELECT published_generations.generation_id
                   FROM published_generations))), '[]'::jsonb) AS competitor_slugs
   FROM generations g
     JOIN vehicles v ON v.id = g.vehicle_id
     JOIN brands b ON b.id = v.brand_id
     LEFT JOIN segments sg ON sg.id = v.segment_id
  WHERE (g.id IN ( SELECT published_generations.generation_id
           FROM published_generations));

-- change: price only when VAT inclusion is stated
create or replace view v_vehicle_hub_preview as
SELECT g.id AS generation_id,
    g.slug AS generation_slug,
    g.code AS generation_code,
    g.kr_launch_date,
    b.slug AS brand_slug,
    b.name AS brand_name,
    b.name_ko AS brand_name_ko,
    v.slug AS model_slug,
    v.model_name,
    v.model_name_ko,
    sg.code AS segment_code,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('trim_id', t.id, 'name', t.name, 'powertrain', t.powertrain, 'drivetrain', t.drivetrain, 'price', p.price, 'currency', p.currency, 'valid_from', p.valid_from, 'verified_at', t.verified_at, 'official_source_url', os.canonical_url) ORDER BY t.name) AS jsonb_agg
           FROM trims t
             LEFT JOIN LATERAL ( SELECT ph.price,
                    ph.currency,
                    ph.valid_from
                   FROM trim_price_history ph
                  WHERE ph.trim_id = t.id AND ph.valid_to IS NULL AND ph.vat_status = 'INCLUDED_STATED'::text
                  ORDER BY ph.valid_from DESC
                 LIMIT 1) p ON true
             LEFT JOIN sources os ON os.id = t.official_source_id
          WHERE t.generation_id = g.id AND t.market_code = 'KR'::bpchar AND t.active), '[]'::jsonb) AS kr_trims,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('dimension', cl.dimension, 'scope', cl.scope, 'review_count', cl.review_count, 'pos', cl.pos, 'neu', cl.neu, 'neg', cl.neg, 'disagreement_index', cl.disagreement_index, 'grade', cl.grade, 'insufficient', cl.insufficient, 'source_count', cl.source_count, 'as_of', cl.as_of) ORDER BY cl.scope, cl.dimension) AS jsonb_agg
           FROM v_consensus_latest_preview cl
          WHERE cl.generation_id = g.id), '[]'::jsonb) AS consensus,
    COALESCE(( SELECT jsonb_agg(g2.slug ORDER BY g2.slug) AS jsonb_agg
           FROM generations g2
             JOIN vehicles v2 ON v2.id = g2.vehicle_id
          WHERE v2.segment_id = v.segment_id AND g2.id <> g.id), '[]'::jsonb) AS competitor_slugs
   FROM generations g
     JOIN vehicles v ON v.id = g.vehicle_id
     JOIN brands b ON b.id = v.brand_id
     LEFT JOIN segments sg ON sg.id = v.segment_id;

-- change: + vat_status
create or replace view browse_current_prices as
SELECT t.generation_id,
    t.id AS trim_id,
    t.name AS trim_name,
    t.drivetrain,
    t.powertrain,
    ph.price,
    ph.currency,
    ph.valid_from,
    t.verified_at,
    ph.vat_status
   FROM trims t
     JOIN trim_price_history ph ON ph.trim_id = t.id AND ph.valid_to IS NULL
  WHERE t.market_code = 'KR'::bpchar AND t.active AND t.verified_at IS NOT NULL;

-- change: + prices_vat_not_stated
create or replace view v_discover_cards as
SELECT g.id AS generation_id,
    g.slug AS generation_slug,
    g.code AS generation_code,
    b.slug AS brand_slug,
    b.name AS brand_name,
    b.name_ko AS brand_name_ko,
    v.slug AS model_slug,
    v.model_name,
    v.model_name_ko,
    s.code AS segment_code,
    s.body_type,
    v.tier,
    ( SELECT min(p.price) AS min
           FROM browse_current_prices p
          WHERE p.generation_id = g.id) AS start_price,
    ( SELECT max(p.price) AS max
           FROM browse_current_prices p
          WHERE p.generation_id = g.id) AS top_price,
    ( SELECT count(*)::integer AS count
           FROM browse_current_prices p
          WHERE p.generation_id = g.id) AS priced_trim_count,
    ( SELECT max(p.verified_at) AS max
           FROM browse_current_prices p
          WHERE p.generation_id = g.id) AS prices_verified_at,
    img.storage_path AS image_storage_path,
    img.image_url,
    img.license AS image_license,
    img.author AS image_author,
    img.source_page_url AS image_source_page_url,
    (g.id IN ( SELECT published_generations.generation_id
           FROM published_generations)) AS has_review_intelligence,
    g.listed_at,
    (EXISTS ( SELECT 1 FROM browse_current_prices p WHERE p.generation_id = g.id AND p.vat_status = 'NOT_STATED'::text)) AS prices_vat_not_stated
   FROM generations g
     JOIN vehicles v ON v.id = g.vehicle_id
     JOIN brands b ON b.id = v.brand_id
     LEFT JOIN segments s ON s.id = v.segment_id
     LEFT JOIN LATERAL ( SELECT i.storage_path,
            i.image_url,
            i.license,
            i.author,
            i.source_page_url
           FROM vehicle_images i
          WHERE i.generation_id = g.id AND i.human_checked
          ORDER BY i.sort_order, i.created_at
         LIMIT 1) img ON true
  WHERE g.listed_at IS NOT NULL;

-- change: kr_trims[].vat_status
create or replace view v_browse_hub as
SELECT g.id AS generation_id,
    g.slug AS generation_slug,
    g.code AS generation_code,
    g.start_year,
    g.kr_launch_date,
    b.slug AS brand_slug,
    b.name AS brand_name,
    b.name_ko AS brand_name_ko,
    v.slug AS model_slug,
    v.model_name,
    v.model_name_ko,
    s.code AS segment_code,
    s.name_ko AS segment_name_ko,
    s.body_type,
    v.tier,
    (g.id IN ( SELECT published_generations.generation_id
           FROM published_generations)) AS has_review_intelligence,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('trim_id', p.trim_id, 'name', p.trim_name, 'drivetrain', p.drivetrain, 'fuel', p.powertrain ->> 'fuel'::text, 'price', p.price, 'currency', p.currency, 'valid_from', p.valid_from, 'verified_at', p.verified_at, 'vat_status', p.vat_status, 'official_source_url', src.canonical_url) ORDER BY p.price, p.trim_name) AS jsonb_agg
           FROM browse_current_prices p
             JOIN trims t ON t.id = p.trim_id
             LEFT JOIN sources src ON src.id = t.official_source_id
          WHERE p.generation_id = g.id), '[]'::jsonb) AS kr_trims
   FROM generations g
     JOIN vehicles v ON v.id = g.vehicle_id
     JOIN brands b ON b.id = v.brand_id
     LEFT JOIN segments s ON s.id = v.segment_id
  WHERE g.listed_at IS NOT NULL;

-- change: + prices_vat_not_stated (the next-car tile shows a start price)
create or replace view v_discovery_next as
SELECT f.slug AS from_generation_slug,
    e.edge_type,
    e.rank,
    c.generation_slug AS to_generation_slug,
    c.generation_code,
    c.brand_slug,
    c.brand_name,
    c.brand_name_ko,
    c.model_slug,
    c.model_name,
    c.model_name_ko,
    c.tier,
    c.start_price,
    c.image_storage_path,
    c.image_url,
    c.image_license,
    c.image_author,
    c.prices_vat_not_stated
   FROM discovery_edges e
     JOIN generations f ON f.id = e.from_generation_id AND f.listed_at IS NOT NULL
     JOIN v_discover_cards c ON c.generation_id = e.to_generation_id
  WHERE e.active;
