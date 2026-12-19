-- Explicit privileges for the server's role. The Functions talk to Postgres only with the service key
-- (role service_role). Supabase grants these by default today; stating them here means the app does not
-- depend on platform defaults that could change. Nothing is granted to anon or authenticated
-- (0001_init.sql revokes their rights, and the schema tests assert they stay denied).
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on function public.stats_counts(text) to service_role;
