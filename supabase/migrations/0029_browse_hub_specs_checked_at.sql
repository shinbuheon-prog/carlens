-- M29 (S15 data cards, 00 D-93, 2026-10-06): v_browse_hub.kr_trims[] carries specs_checked_at (the moment a person
-- compared the official specs with their source) next to specs and specs_source_url, so public surfaces (hub spec
-- block, data cards, video scenes) print the check date from the view instead of a seed CSV. Same filter as 0023:
-- the three spec fields are public only when specs_checked_at is set. Columns, grants and the row filter are unchanged.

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
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('trim_id', p.trim_id, 'name', p.trim_name, 'drivetrain', p.drivetrain, 'fuel', p.powertrain ->> 'fuel'::text, 'price', p.price, 'currency', p.currency, 'valid_from', p.valid_from, 'verified_at', p.verified_at, 'vat_status', p.vat_status, 'official_source_url', src.canonical_url, 'specs', CASE WHEN t.specs_checked_at IS NOT NULL THEN t.specs ELSE NULL::jsonb END, 'specs_source_url', CASE WHEN t.specs_checked_at IS NOT NULL THEN t.specs_source_url ELSE NULL::text END, 'specs_checked_at', t.specs_checked_at) ORDER BY p.price, p.trim_name) AS jsonb_agg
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
