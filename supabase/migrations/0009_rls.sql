-- M9: RLS (02 §7, 00 D-22, D-26), status-column guard (G2), private storage bucket.

create or replace function current_app_role() returns app_role
language sql stable security definer set search_path = public as $$
  select app_role from users where id = auth.uid() and active
$$;

create or replace function is_editor() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(current_app_role() in ('ADMIN', 'EDITOR'), false)
$$;

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(current_app_role() = 'ADMIN', false)
$$;

revoke all on function current_app_role() from public, anon;
revoke all on function is_editor() from public, anon;
revoke all on function is_admin() from public, anon;
grant execute on function current_app_role(), is_editor(), is_admin() to authenticated, service_role;

-- anon: no table access at all; public reads go through v_* views (0010).
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke all on functions from anon;

-- EDITOR (and ADMIN): SELECT / INSERT / UPDATE on the 02 §7 list.
do $$
declare t text;
begin
  foreach t in array array[
    'sources', 'reviews', 'claims', 'claim_evidence', 'trims', 'trim_price_history',
    'trim_mappings', 'trim_mapping_dimensions', 'contents', 'content_claims']
  loop
    execute format('create policy editor_select on %I for select to authenticated using (is_editor())', t);
    execute format('create policy editor_insert on %I for insert to authenticated with check (is_editor())', t);
    execute format('create policy editor_update on %I for update to authenticated using (is_editor()) with check (is_editor())', t);
  end loop;
end $$;

-- ADMIN: everything (02 §7 "전체 + approvals INSERT + users 관리"),
-- except claim_verifications, which is append-only for everyone (D-26).
do $$
declare t text;
begin
  foreach t in array array[
    'users', 'app_config', 'markets', 'state_transitions', 'workflow_runs',
    'brands', 'segments', 'vehicles', 'generations', 'trims', 'trim_price_history',
    'reviewers', 'sources', 'source_snapshots', 'reviews', 'claims', 'claim_evidence',
    'trim_mappings', 'trim_mapping_dimensions',
    'contents', 'content_claims', 'assets', 'publications', 'approvals',
    'analytics_events', 'consensus_snapshots']
  loop
    execute format('create policy admin_all on %I for all to authenticated using (is_admin()) with check (is_admin())', t);
  end loop;
end $$;

-- D-26: claim_verifications is append-only; verifier must be the caller.
create policy editor_select on claim_verifications
  for select to authenticated using (is_editor());
create policy editor_insert on claim_verifications
  for insert to authenticated with check (is_editor() and verified_by = auth.uid());

-- G2 / 05 §6: status columns change only inside transition(); rows are created
-- in their initial state. transition() sets carlens.in_transition for its own update.
create or replace function guard_status_column() returns trigger
language plpgsql as $$
begin
  if coalesce(current_setting('carlens.in_transition', true), 'off') = 'on' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.status::text <> tg_argv[0] then
      raise exception 'TRANSITION_NOT_ALLOWED'
        using detail = format('%s rows are created in status %s', tg_table_name, tg_argv[0]);
    end if;
  elsif new.status is distinct from old.status then
    raise exception 'TRANSITION_NOT_ALLOWED'
      using detail = format('%s.status changes only via transition()', tg_table_name);
  end if;
  return new;
end $$;

create trigger sources_status_guard before insert or update on sources
  for each row execute function guard_status_column('NEW');
create trigger reviews_status_guard before insert or update on reviews
  for each row execute function guard_status_column('EXTRACTED');
create trigger claims_status_guard before insert or update on claims
  for each row execute function guard_status_column('EXTRACTED');
create trigger contents_status_guard before insert or update on contents
  for each row execute function guard_status_column('IDEA');

-- 00 §6 RAW_TEXT_STORAGE: private bucket, no policies => service_role only.
insert into storage.buckets (id, name, public)
values ('source-raw', 'source-raw', false)
on conflict (id) do nothing;
