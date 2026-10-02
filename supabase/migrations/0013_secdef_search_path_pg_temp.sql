-- Pin pg_temp last in the search_path of every SECURITY DEFINER function.
-- With only `public` listed, PostgreSQL still searches pg_temp first, so a caller
-- could shadow a table (e.g. a temp `approvals`) inside a definer function.
-- Earlier migrations are already committed, so this is applied with ALTER FUNCTION.

alter function app_config_num(text) set search_path = public, pg_temp;
alter function check_publish_gate(uuid) set search_path = public, pg_temp;
alter function content_hash(uuid) set search_path = public, pg_temp;
alter function current_app_role() set search_path = public, pg_temp;
alter function is_admin() set search_path = public, pg_temp;
alter function is_editor() set search_path = public, pg_temp;
alter function publish_gate_report(uuid) set search_path = public, pg_temp;
alter function transition(text, uuid, text, actor_type, uuid, text) set search_path = public, pg_temp;
