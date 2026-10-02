-- carlens E-track optional backend (D-39, D-42, D-53). Rehearsal 2 only, optional.
-- Run in a SEPARATE Supabase project created for the event (Lovable's Supabase integration, SQL editor).
-- Never in the carlens operational project, never in this repo's supabase/ folder.
-- No service-role key anywhere: the browser uses the anon key and the functions below only.
-- Emails are stored only with consent = true. Retention period: D-43, still undecided.

-- 1. Anonymous "보고 싶어요" counters, one row per coming_soon car (data/cars.json). No per-click rows.
create table public.interest_counts (
  car_slug text primary key,
  count integer not null default 0 check (count >= 0)
);

insert into public.interest_counts (car_slug) values
  ('bmw-x5'), ('bmw-7'), ('bmw-x7'), ('defender'), ('range-rover-sport'), ('taycan'), ('xc90'), ('rx-500h');

-- 2. Notify sign-ups: email only, and only when the consent box was checked.
create table public.notify_signups (
  id bigint generated always as identity primary key,
  email text not null check (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$' and length(email) <= 254),
  consent boolean not null check (consent = true),
  created_at timestamptz not null default now()
);

alter table public.interest_counts enable row level security;
alter table public.notify_signups enable row level security;

-- Supabase grants table privileges to anon/authenticated by default; take them all back first.
revoke all on table public.interest_counts from public, anon, authenticated;
revoke all on table public.notify_signups from public, anon, authenticated;

-- anon may only INSERT sign-ups (email, consent). No SELECT/UPDATE/DELETE privilege and no such policy.
grant insert (email, consent) on table public.notify_signups to anon;
create policy notify_signups_insert_with_consent on public.notify_signups
  for insert to anon with check (consent = true);

-- 3. Counters change only through this function: +1 or -1, never below 0, known slugs only.
-- "Once per browser" stays in the client (localStorage); the server does not identify anyone (D-39).
create function public.bump_interest(p_slug text, p_delta integer)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v integer;
begin
  if p_delta is null or p_delta not in (1, -1) then
    raise exception 'p_delta must be 1 or -1';
  end if;
  update public.interest_counts
     set count = greatest(count + p_delta, 0)
   where car_slug = p_slug
  returning count into v;
  if not found then
    raise exception 'unknown car_slug';
  end if;
  return v;
end;
$$;

-- 4. Read-only totals: car_slug and count only, no personal data.
create function public.get_interest_counts()
returns table (car_slug text, count integer)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select c.car_slug, c.count from public.interest_counts c order by c.car_slug;
$$;

revoke all on function public.bump_interest(text, integer) from public, anon, authenticated;
revoke all on function public.get_interest_counts() from public, anon, authenticated;
grant execute on function public.bump_interest(text, integer) to anon;
grant execute on function public.get_interest_counts() to anon;
