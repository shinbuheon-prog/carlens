-- M3: vehicle / market master (02 §3.1). Source FKs are added in M4.

create table brands (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  name_ko text,
  country_code char(2),
  slug text not null unique,
  created_at timestamptz not null default now()
);

create table segments (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name_ko text not null,
  body_type text,
  default_weights jsonb
);

create table vehicles (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid references brands (id),
  segment_id uuid references segments (id),
  model_name text not null,
  model_name_ko text,
  slug text not null,
  -- 00 "Session 0 결정" D-07
  status text not null default 'ACTIVE' check (status in ('ACTIVE')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand_id, slug)
);
create trigger vehicles_updated_at before update on vehicles
  for each row execute function set_updated_at();

create table generations (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid references vehicles (id),
  code text not null,
  slug text not null unique,
  start_year smallint,
  end_year smallint,
  global_launch_date date,
  kr_launch_date date,
  facelift_of uuid references generations (id),
  -- 00 "Session 0 결정" D-07
  status text not null default 'ACTIVE' check (status in ('ACTIVE')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (vehicle_id, code)
);
create trigger generations_updated_at before update on generations
  for each row execute function set_updated_at();

create table trims (
  id uuid primary key default gen_random_uuid(),
  generation_id uuid references generations (id),
  market_code char(2) references markets (code),
  name text not null,
  powertrain jsonb,
  drivetrain text,
  specs jsonb,
  official_source_id uuid,
  verified_at timestamptz,
  verified_by uuid references users (id),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (generation_id, market_code, name)
);
create index trims_generation_market_idx on trims (generation_id, market_code);
create trigger trims_updated_at before update on trims
  for each row execute function set_updated_at();

create table trim_price_history (
  id uuid primary key default gen_random_uuid(),
  trim_id uuid references trims (id),
  price numeric(14,2) not null,
  currency char(3) not null,
  valid_from date not null,
  valid_to date,
  source_id uuid,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  check (valid_to is null or valid_to >= valid_from)
);
create index trim_price_history_trim_idx on trim_price_history (trim_id, valid_from desc);

alter table brands enable row level security;
alter table segments enable row level security;
alter table vehicles enable row level security;
alter table generations enable row level security;
alter table trims enable row level security;
alter table trim_price_history enable row level security;
