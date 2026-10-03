-- M18 (Phase 2 / S11): catalog tiers, vehicle photos, Next Car edges, Dream Garage, Discovery events and the public
-- browse views (00 D-80~D-88, 02 §3.4).
--   vehicles.tier            TIER_A (review intelligence) | TIER_B (browse only; no consensus, no score)
--   generations.listed_at    a person (ADMIN) lists a generation on the browse surfaces (D-88); nothing is listed by default
--   vehicle_images           Commons / checked OEM media only (D-83); public only when human_checked by a signed-in editor
--   discovery_edges          operator-curated "next car" (D-84), no LLM
--   garage_items             anonymous Dream Garage, HMAC of the session cookie only (D-85); server (service role) only
--   event_name               + Discovery events (02 §3.4)
-- Public views (owner rights like 0010/0015, so anon needs no table grant): v_discover_cards, v_vehicle_images,
-- v_discovery_next. Every row they return belongs to a listed generation.

alter table vehicles add column tier text not null default 'TIER_B' check (tier in ('TIER_A', 'TIER_B'));

alter table generations add column listed_at timestamptz;
alter table generations add column listed_by uuid references users (id);
alter table generations add constraint generations_listed_by_person check ((listed_at is null) = (listed_by is null));

create table vehicle_images (
  id uuid primary key default gen_random_uuid(),
  generation_id uuid not null references generations (id),
  trim_id uuid references trims (id),
  -- one of: a path in our public image bucket (resized copy) or the original file URL
  storage_path text,
  image_url text,
  source_page_url text not null,
  license text not null,
  license_url text,
  author text,
  changes text,
  alt_ko text,
  sort_order int not null default 100,
  retrieved_at date not null,
  human_checked boolean not null default false,
  checked_by uuid references users (id),
  checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (storage_path is not null or image_url is not null),
  check (not human_checked or (checked_by is not null and checked_at is not null)),
  -- D-83: Commons pages or a manufacturer media page; the license text must say which
  check (source_page_url ~ '^https://')
);
create index vehicle_images_generation_idx on vehicle_images (generation_id, sort_order);
create trigger vehicle_images_updated_at before update on vehicle_images
  for each row execute function set_updated_at();

-- D-83: only a signed-in editor can mark a photo checked, as themselves (the service role has no auth.uid()).
create or replace function vehicle_images_human_check() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.human_checked and (tg_op = 'INSERT' or not old.human_checked) then
    if auth.uid() is null or new.checked_by is distinct from auth.uid() or not is_editor() then
      raise exception 'HUMAN_CHECK_REQUIRED: vehicle_images.human_checked is set by a signed-in editor as themselves'
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
create trigger vehicle_images_human_check before insert or update on vehicle_images
  for each row execute function vehicle_images_human_check();

create table discovery_edges (
  id uuid primary key default gen_random_uuid(),
  from_generation_id uuid not null references generations (id),
  to_generation_id uuid not null references generations (id),
  edge_type text not null check (edge_type in ('SAME_SEGMENT', 'PRICE_NEIGHBOR', 'ASPIRATIONAL', 'ALTERNATIVE')),
  rank int not null default 100,
  active boolean not null default true,
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (from_generation_id, to_generation_id, edge_type),
  check (from_generation_id <> to_generation_id)
);
create index discovery_edges_from_idx on discovery_edges (from_generation_id, active, rank);
create trigger discovery_edges_updated_at before update on discovery_edges
  for each row execute function set_updated_at();

create table garage_items (
  id uuid primary key default gen_random_uuid(),
  visitor_key_hash text not null check (visitor_key_hash ~ '^[0-9a-f]{64}$'),
  generation_id uuid not null references generations (id),
  source_surface text check (source_surface in ('DISCOVER', 'VEHICLE_HUB', 'COMPARE', 'GARAGE', 'NEXT_CAR')),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index garage_items_one_live on garage_items (visitor_key_hash, generation_id) where deleted_at is null;
create index garage_items_visitor_idx on garage_items (visitor_key_hash, created_at desc);

alter type event_name add value if not exists 'DISCOVER_VIEW';
alter type event_name add value if not exists 'CARD_IMPRESSION';
alter type event_name add value if not exists 'VEHICLE_OPEN';
alter type event_name add value if not exists 'SAVE';
alter type event_name add value if not exists 'UNSAVE';
alter type event_name add value if not exists 'NEXT_CAR_CLICK';
alter type event_name add value if not exists 'GARAGE_VIEW';
alter type event_name add value if not exists 'GARAGE_COMPARE_START';

-- RLS: editors curate photos and edges; ADMIN everything on them; the garage is service-role only.
alter table vehicle_images enable row level security;
alter table discovery_edges enable row level security;
alter table garage_items enable row level security;
revoke all on vehicle_images, discovery_edges, garage_items from anon;
revoke all on garage_items from authenticated;
do $$
declare t text;
begin
  foreach t in array array['vehicle_images', 'discovery_edges'] loop
    execute format('create policy editor_select on %I for select to authenticated using (is_editor())', t);
    execute format('create policy editor_insert on %I for insert to authenticated with check (is_editor())', t);
    execute format('create policy editor_update on %I for update to authenticated using (is_editor()) with check (is_editor())', t);
    execute format('create policy admin_all on %I for all to authenticated using (is_admin()) with check (is_admin())', t);
  end loop;
end $$;

-- Current KR price per trim: the open price row of an active, verified KR trim.
create view browse_current_prices as
select t.generation_id, t.id as trim_id, t.name as trim_name, t.drivetrain, t.powertrain,
       ph.price, ph.currency, ph.valid_from, t.verified_at
from trims t
join trim_price_history ph on ph.trim_id = t.id and ph.valid_to is null
where t.market_code = 'KR' and t.active and t.verified_at is not null;
revoke all on browse_current_prices from anon, authenticated;

create view v_vehicle_images as
select i.id as image_id, g.slug as generation_slug, i.trim_id, i.storage_path, i.image_url,
       i.source_page_url, i.license, i.license_url, i.author, i.changes, i.alt_ko, i.sort_order
from vehicle_images i
join generations g on g.id = i.generation_id
where i.human_checked and g.listed_at is not null;

create view v_discover_cards as
select g.id as generation_id,
       g.slug as generation_slug,
       g.code as generation_code,
       b.slug as brand_slug, b.name as brand_name, b.name_ko as brand_name_ko,
       v.slug as model_slug, v.model_name, v.model_name_ko,
       s.code as segment_code, s.body_type,
       v.tier,
       (select min(p.price) from browse_current_prices p where p.generation_id = g.id) as start_price,
       (select max(p.price) from browse_current_prices p where p.generation_id = g.id) as top_price,
       (select count(*)::int from browse_current_prices p where p.generation_id = g.id) as priced_trim_count,
       (select max(p.verified_at) from browse_current_prices p where p.generation_id = g.id) as prices_verified_at,
       img.storage_path as image_storage_path, img.image_url, img.license as image_license,
       img.author as image_author, img.source_page_url as image_source_page_url,
       g.id in (select generation_id from published_generations) as has_review_intelligence,
       g.listed_at
from generations g
join vehicles v on v.id = g.vehicle_id
join brands b on b.id = v.brand_id
left join segments s on s.id = v.segment_id
left join lateral (
  select i.storage_path, i.image_url, i.license, i.author, i.source_page_url
  from vehicle_images i where i.generation_id = g.id and i.human_checked
  order by i.sort_order, i.created_at limit 1
) img on true
where g.listed_at is not null;

create view v_discovery_next as
select f.slug as from_generation_slug,
       e.edge_type, e.rank,
       c.generation_slug as to_generation_slug, c.generation_code, c.brand_slug, c.brand_name, c.brand_name_ko,
       c.model_slug, c.model_name, c.model_name_ko, c.tier, c.start_price,
       c.image_storage_path, c.image_url, c.image_license, c.image_author
from discovery_edges e
join generations f on f.id = e.from_generation_id and f.listed_at is not null
join v_discover_cards c on c.generation_id = e.to_generation_id
where e.active;

grant select on v_discover_cards, v_vehicle_images, v_discovery_next to anon, authenticated;
