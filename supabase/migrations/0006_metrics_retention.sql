-- Anonymous daily counters (docs/metrics.md) and indexes for the retention job. Adds only: no existing row changes.
-- Rollback: drop function metric_hit(text); drop table metrics; drop index submissions_created_idx, email_signups_consent_idx;

create table metrics (
  day  date   not null default (now() at time zone 'utc')::date,
  name text   not null check (name ~ '^[a-z_]{1,40}$'),
  n    bigint not null default 0,
  primary key (day, name)
);
alter table metrics enable row level security;
revoke all on metrics from anon, authenticated;
grant select, insert, update, delete on metrics to service_role;

create function metric_hit(metric text)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  insert into metrics (name, n) values (metric, 1)
  on conflict (day, name) do update set n = metrics.n + 1;
$$;
revoke execute on function metric_hit(text) from public, anon, authenticated;
grant execute on function metric_hit(text) to service_role;

create index submissions_created_idx on submissions (created_at);
create index email_signups_consent_idx on email_signups (consent_at);
