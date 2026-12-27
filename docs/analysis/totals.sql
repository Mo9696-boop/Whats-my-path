-- Totals of the finished assessments, one row per question and answer. Read only.
-- Never reads the free text, the links or the time of day. `shown` is what may be published: groups under 10 people are hidden.
-- Run it in the SQL editor of Supabase, then use « Export » to get a CSV.
with s as (select answers a, profile_type, result_snapshot r, lang, created_at from submissions where quiz_id = 'diagnostic'),
rows as (
  select 'month' q, to_char(created_at, 'YYYY-MM') v from s
  union all select 'language', lang from s
  union all select 'profile', profile_type from s
  union all select 'first_career', r #>> '{careers,0,id}' from s
  union all select 'in_the_list', c ->> 'id' from s, jsonb_array_elements(r -> 'careers') c
  union all select k.key, coalesce(x.v, k.value #>> '{}') from s, jsonb_each(a) k
    left join lateral jsonb_array_elements_text(case when jsonb_typeof(k.value) = 'array' then k.value else '[]' end) x(v) on true
    where k.value <> '[]'::jsonb
)
select q as question, v as answer, count(*) as people, (select count(*) from s) as finished,
  round(100.0 * count(*) / (select count(*) from s), 1) as percent,
  case when count(*) >= 10 then count(*)::text else 'under 10' end as shown
from rows where v is not null group by q, v order by q, count(*) desc;
