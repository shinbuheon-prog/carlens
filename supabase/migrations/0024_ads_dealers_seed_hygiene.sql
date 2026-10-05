-- M24 (Phase 3-1, 00 D-98 ADS_FIREWALL, D-101 DEALER_TAB_IS_AD; seed hygiene for P3-1 ④).
--   dealer_channels: official-dealer channel links shown on /partners/dealers as ads (label fixed '광고').
--   ad_slots: banner slots, page_scope limited to hub_footer / brand_footer / partners (the firewall at the DB level).
--   Both are public only through v_* views and only after a person sets listed_at (listed_by pairs with it).
--   vehicle_images.withdrawn_at: a candidate removed from the seed CSVs (seed --prune) is hidden, never deleted.
--   seed_runs: one row per seed run (who ran it is the service role; target host, counts, pruned).

create table dealer_channels (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references brands (id),
  dealer_name text not null check (length(dealer_name) between 1 and 80),
  channel_url text not null check (channel_url ~ '^https://'),
  disclosure_label text not null default '광고' check (disclosure_label = '광고'),
  contract_start date not null,
  contract_end date not null,
  listed_at timestamptz,
  listed_by uuid references users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (contract_end >= contract_start),
  check ((listed_at is null) = (listed_by is null))
);

create table ad_slots (
  id uuid primary key default gen_random_uuid(),
  slot_key text not null unique check (slot_key ~ '^[a-z0-9-]{1,40}$'),
  page_scope text not null check (page_scope in ('hub_footer', 'brand_footer', 'partners')),
  partner_id uuid,                 -- the advertiser (contract kept outside the app; no payments here)
  partner_name text not null check (length(partner_name) between 1 and 80),
  creative_url text not null check (creative_url ~ '^https://'),
  target_url text not null check (target_url ~ '^https://'),
  alt_ko text not null check (length(alt_ko) between 1 and 120),
  disclosure_label text not null default '광고' check (disclosure_label = '광고'),
  brand_id uuid references brands (id),           -- optional: show only on this brand's pages
  starts_on date,
  ends_on date,
  listed_at timestamptz,
  listed_by uuid references users (id),
  created_at timestamptz not null default now(),
  check (ends_on is null or starts_on is null or ends_on >= starts_on),
  check ((listed_at is null) = (listed_by is null))
);

alter table vehicle_images add column withdrawn_at timestamptz;

create table seed_runs (
  id uuid primary key default gen_random_uuid(),
  target_host text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'RUNNING' check (status in ('RUNNING', 'SUCCEEDED', 'FAILED')),
  counts jsonb not null default '{}'::jsonb,
  pruned jsonb not null default '[]'::jsonb,
  error text
);

alter table dealer_channels enable row level security;
alter table ad_slots enable row level security;
alter table seed_runs enable row level security;
revoke all on dealer_channels, ad_slots, seed_runs from anon;
do $$
declare t text;
begin
  foreach t in array array['dealer_channels', 'ad_slots'] loop
    execute format('create policy editor_select on %I for select to authenticated using (is_editor())', t);
    execute format('create policy admin_all on %I for all to authenticated using (is_admin()) with check (is_admin())', t);
  end loop;
end $$;
create policy editor_select on seed_runs for select to authenticated using (is_editor());

-- public: listed rows inside their dates only; no ids of people, no contract details beyond the period
create view v_dealer_channels as
select d.id as channel_id, b.slug as brand_slug, b.name as brand_name, b.name_ko as brand_name_ko,
       d.dealer_name, d.channel_url, d.disclosure_label, d.contract_start, d.contract_end
from dealer_channels d
join brands b on b.id = d.brand_id
where d.listed_at is not null and current_date between d.contract_start and d.contract_end;

create view v_ad_slots as
select a.slot_key, a.page_scope, a.partner_name, a.creative_url, a.target_url, a.alt_ko, a.disclosure_label,
       b.slug as brand_slug
from ad_slots a
left join brands b on b.id = a.brand_id
where a.listed_at is not null
  and (a.starts_on is null or a.starts_on <= current_date)
  and (a.ends_on is null or a.ends_on >= current_date);

grant select on v_dealer_channels, v_ad_slots to anon, authenticated;

-- change: withdrawn candidates never show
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
  WHERE i.human_checked AND g.listed_at IS NOT NULL AND (i.storage_path IS NOT NULL OR i.blur_regions = '[]'::jsonb) AND i.withdrawn_at IS NULL;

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
          WHERE i.generation_id = g.id AND i.human_checked AND (i.storage_path IS NOT NULL OR i.blur_regions = '[]'::jsonb) AND i.withdrawn_at IS NULL
          ORDER BY i.sort_order, i.created_at
         LIMIT 1) img ON true
  WHERE g.listed_at IS NOT NULL;
