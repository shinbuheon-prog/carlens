-- M23 (Phase 2): official KR specs per trim (00 D-93) and plate blurring for photo copies (00 D-91 amendment).
--   trims.specs (0003) gets its provenance: specs_source_url (official KR page / PDF) and specs_checked_at. The browse
--   hub shows specs only when both are set. Keys are fixed by packages/schemas TRIM_SPEC_KEYS; values are as stated
--   (no unit conversion).
--   vehicle_images.blur_regions: rectangles (0..1 of width/height) an editor marks over plates; the server blurs them
--   when it copies the photo into vehicle-images, and the credit line says so (CC BY-SA: indicate changes).

alter table trims
  add column specs_source_url text check (specs_source_url is null or specs_source_url ~ '^https://'),
  add column specs_checked_at timestamptz,
  add constraint trims_specs_provenance check (specs is null or specs_checked_at is null or specs_source_url is not null);

alter table vehicle_images
  add column blur_regions jsonb not null default '[]'::jsonb check (jsonb_typeof(blur_regions) = 'array' and jsonb_array_length(blur_regions) <= 8);

-- change: kr_trims[].specs / specs_source_url (checked specs only)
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
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('trim_id', p.trim_id, 'name', p.trim_name, 'drivetrain', p.drivetrain, 'fuel', p.powertrain ->> 'fuel'::text, 'price', p.price, 'currency', p.currency, 'valid_from', p.valid_from, 'verified_at', p.verified_at, 'vat_status', p.vat_status, 'official_source_url', src.canonical_url, 'specs', CASE WHEN t.specs_checked_at IS NOT NULL THEN t.specs ELSE NULL::jsonb END, 'specs_source_url', CASE WHEN t.specs_checked_at IS NOT NULL THEN t.specs_source_url ELSE NULL::text END) ORDER BY p.price, p.trim_name) AS jsonb_agg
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

-- change: a photo marked for blurring is public only once the blurred copy exists (never the raw Commons file)
create or replace view v_vehicle_images as
SELECT i.id AS image_id,
    g.slug AS generation_slug,
    i.trim_id,
    i.storage_path,
    i.image_url,
    i.source_page_url,
    i.license,
    i.license_url,
    i.author,
    i.changes,
    i.alt_ko,
    i.sort_order
   FROM vehicle_images i
     JOIN generations g ON g.id = i.generation_id
  WHERE i.human_checked AND g.listed_at IS NOT NULL AND (i.storage_path IS NOT NULL OR i.blur_regions = '[]'::jsonb);

-- change: same rule for the card photo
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
          WHERE i.generation_id = g.id AND i.human_checked AND (i.storage_path IS NOT NULL OR i.blur_regions = '[]'::jsonb)
          ORDER BY i.sort_order, i.created_at
         LIMIT 1) img ON true
  WHERE g.listed_at IS NOT NULL;
