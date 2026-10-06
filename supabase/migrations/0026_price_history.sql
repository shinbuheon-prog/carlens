-- M26 (track G · G2-1, 2026-10-06): official price history is kept, never overwritten.
--   Every writer (scripts/seed.ts, /admin trims addPrice) inserts a new row with a new valid_from when a price changes.
--   Until now only the admin path closed the previous open row; the seed left two open rows (two "current" prices).
--   The rules now live in the DB so every writer gets the same result:
--     * one row per (trim, valid_from)
--     * inserting a newer row closes the open row(s) the day before its valid_from
--     * inserting an older row (backfill) gets valid_to = the day before the next row
--     * price, currency, valid_from, vat_status and trim of a stored row cannot change (a change is a new row);
--       valid_to, source_id and verified_at can still be filled in

-- one-time repair: if a trim has more than one open row, close all but the newest the day before the next one
update trim_price_history p
   set valid_to = n.next_from - 1
  from (select id, lead(valid_from) over (partition by trim_id order by valid_from) as next_from
          from trim_price_history where valid_to is null) n
 where p.id = n.id and n.next_from is not null;

create unique index trim_price_history_trim_from_uq on trim_price_history (trim_id, valid_from);

create or replace function trim_price_history_before_insert() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare nxt date;
begin
  if new.valid_to is null then
    select min(valid_from) into nxt from trim_price_history where trim_id = new.trim_id and valid_from > new.valid_from;
    if nxt is not null then new.valid_to := nxt - 1; end if;
  end if;
  return new;
end $$;

create or replace function trim_price_history_after_insert() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  update trim_price_history
     set valid_to = new.valid_from - 1
   where trim_id = new.trim_id and id <> new.id and valid_to is null and valid_from < new.valid_from;
  return null;
end $$;

create or replace function trim_price_history_immutable() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.price is distinct from old.price or new.currency is distinct from old.currency
     or new.valid_from is distinct from old.valid_from or new.vat_status is distinct from old.vat_status
     or new.trim_id is distinct from old.trim_id then
    raise exception 'PRICE_HISTORY_IMMUTABLE: a stored official price is not changed; insert a row with a new valid_from'
      using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger trim_price_history_before_insert before insert on trim_price_history
  for each row execute function trim_price_history_before_insert();
create trigger trim_price_history_after_insert after insert on trim_price_history
  for each row execute function trim_price_history_after_insert();
create trigger trim_price_history_immutable before update on trim_price_history
  for each row execute function trim_price_history_immutable();

-- G2-1 change detection with the weekly source check (D-112): the response headers that tell whether an official page
-- changed. scripts/ops/link-liveness.ts compares them with the previous OK check and lists PRICE / SPECS sources whose
-- page changed, for a person to open the price list and add a new row (nothing is read from the page automatically).
alter table source_link_checks
  add column etag text,
  add column last_modified text,
  add column content_length bigint;
