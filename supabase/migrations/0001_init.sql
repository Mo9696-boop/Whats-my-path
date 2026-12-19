-- L'Après-Thèse engine: initial schema.
-- Security model: RLS is enabled on every table with NO policies, so the anon and
-- authenticated roles can read/write nothing. Only the service role (server side) has access.

-- ---------------------------------------------------------------- content

create table sectors (
  id         text primary key,            -- legacy display string, e.g. 'Pharma / CRO'
  label      jsonb not null,
  colors     jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table categories (
  id         text primary key,
  label      jsonb not null,
  sub        jsonb not null,
  icon_svg   text not null,
  colors     jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table profile_types (
  id          text primary key,
  name        jsonb not null,
  tagline     jsonb not null,
  description jsonb not null,
  color       text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table careers (
  id          text primary key,
  sector      text not null references sectors(id),
  categories  text[] not null default '{}',
  goals       text[] not null default '{}',
  min_stage   int not null check (min_stage between 0 and 4),
  title       jsonb not null,
  description jsonb not null,
  published   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table options (
  set_id text not null,
  id     text not null,
  label  jsonb not null,
  descr  jsonb,
  sort   int not null default 0,
  primary key (set_id, id)
);

create table quizzes (
  id         text not null,
  version    int not null,
  title      jsonb not null,
  definition jsonb not null,
  created_at timestamptz not null default now(),
  primary key (id, version)
);

-- ---------------------------------------------------------------- user data (private)

create table submissions (
  id              uuid primary key default gen_random_uuid(),
  public_token    text not null unique,
  delete_token    text not null unique,
  quiz_id         text not null,
  quiz_version    int not null,
  answers         jsonb not null,
  free_text       text check (char_length(free_text) <= 600),
  profile_type    text,
  career_scores   jsonb,
  result_snapshot jsonb not null,
  analysis_source text not null default 'template' check (analysis_source in ('template', 'ai')),
  analysis        jsonb,
  ai_started_at   timestamptz,
  lang            text not null check (lang in ('fr', 'en')),
  created_at      timestamptz not null default now()
);

create table email_signups (
  id                uuid primary key default gen_random_uuid(),
  email             text not null unique check (email = lower(email)),
  consent_text      text not null,
  consent_at        timestamptz not null,
  submission_id     uuid references submissions(id) on delete cascade,
  lang              text not null check (lang in ('fr', 'en')),
  unsubscribed_at   timestamptz,
  unsubscribe_token text not null unique,
  created_at        timestamptz not null default now()
);

create table ai_usage (
  id            bigint generated always as identity primary key,
  submission_id uuid references submissions(id) on delete cascade,
  model         text,
  input_tokens  int,
  output_tokens int,
  ok            boolean,
  created_at    timestamptz not null default now()
);
create index ai_usage_submission_idx on ai_usage (submission_id);
create index ai_usage_created_idx on ai_usage (created_at);

create table rate_limits (
  key_hash   text not null,
  bucket     text not null,
  created_at timestamptz not null default now()
);
create index rate_limits_lookup_idx on rate_limits (bucket, key_hash, created_at);

-- ---------------------------------------------------------------- row level security

alter table sectors       enable row level security;
alter table categories    enable row level security;
alter table profile_types enable row level security;
alter table careers       enable row level security;
alter table options       enable row level security;
alter table quizzes       enable row level security;
alter table submissions   enable row level security;
alter table email_signups enable row level security;
alter table ai_usage      enable row level security;
alter table rate_limits   enable row level security;

-- ---------------------------------------------------------------- privileges
-- Defence in depth: Supabase grants anon/authenticated full table rights and EXECUTE on new
-- functions by default. Remove them so RLS is not the only barrier, now and for future objects.

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
-- Functions: PUBLIC's EXECUTE comes from the global (not schema-level) implicit default, so it
-- must be revoked globally; the schema-level entry Supabase adds for anon/authenticated is
-- revoked separately. service_role keeps EXECUTE on new functions.
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated;
alter default privileges for role postgres grant execute on functions to service_role;

-- ---------------------------------------------------------------- stats

-- Raw counts per bucket for one dimension. Server-only: small-bucket suppression
-- happens in the API layer, so these raw counts must never be callable by anon/authenticated.
create function stats_counts(dim text)
returns table (bucket text, n bigint)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  case dim
    when 'profile' then
      return query
        select s.profile_type, count(*) from submissions s
        where s.profile_type is not null group by 1;
    when 'field', 'edu', 'satisfaction', 'location' then
      return query
        select s.answers ->> dim, count(*) from submissions s
        where s.answers ->> dim is not null group by 1;
    when 'goals', 'cats' then
      return query
        select v.val, count(*)
        from submissions s
        cross join lateral jsonb_array_elements_text(
          case when jsonb_typeof(s.answers -> dim) = 'array' then s.answers -> dim else '[]'::jsonb end
        ) as v(val)
        group by 1;
    else
      raise exception 'stats_counts: unknown dimension %', dim using errcode = '22023';
  end case;
end;
$$;

revoke execute on function stats_counts(text) from public, anon, authenticated;
grant execute on function stats_counts(text) to service_role;
