-- M22 (Phase 2): official test-drive link per brand (00 D-92); v_discover_cards.fuels for attribute rows on /discover.
--   brands.test_drive_url: the brand's own Korean test-drive request page (manufacturer / official importer site only),
--   opened and checked by a person (test_drive_checked_at). carlens only links out: no personal data, no fee, the same
--   button for every brand that has one. v_browse_hub appends brand_test_drive_url (body = 0020 definition).

alter table brands
  add column test_drive_url text check (test_drive_url is null or test_drive_url ~ '^https://'),
  add column test_drive_checked_at timestamptz,
  add constraint brands_test_drive_checked check (test_drive_url is null or test_drive_checked_at is not null);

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
          WHERE p.generation_id = g.id), '[]'::jsonb) AS kr_trims,
    b.test_drive_url AS brand_test_drive_url
   FROM generations g
     JOIN vehicles v ON v.id = g.vehicle_id
     JOIN brands b ON b.id = v.brand_id
     LEFT JOIN segments s ON s.id = v.segment_id
  WHERE g.listed_at IS NOT NULL;

-- change: + fuels (fuels of the priced KR trims, e.g. {ev}, {gasoline,phev}) for attribute rows (electric, hybrid)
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
    (EXISTS ( SELECT 1
           FROM browse_current_prices p
          WHERE p.generation_id = g.id AND p.vat_status = 'NOT_STATED'::text)) AS prices_vat_not_stated,
    ( SELECT array_agg(DISTINCT p.powertrain ->> 'fuel'::text ORDER BY (p.powertrain ->> 'fuel'::text)) AS array_agg
           FROM browse_current_prices p
          WHERE p.generation_id = g.id AND (p.powertrain ->> 'fuel'::text) IS NOT NULL) AS fuels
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
