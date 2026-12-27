-- One row per finished assessment, for an analysis in Excel, R or Python. Keep this file private: only totals are published.
-- No link, no free text, no exact date. Run it in the SQL editor of Supabase, then « Export » to get a CSV.
select row_number() over (order by random()) as n, to_char(created_at, 'YYYY-MM') as month, lang,
  answers ->> 'location' as country, answers ->> 'edu' as stage, answers ->> 'timeline' as timeline, answers ->> 'field' as field,
  answers ->> 'exp' as experience, answers ->> 'workstyle' as workstyle, answers ->> 'risk' as risk,
  (select string_agg(x, ', ') from jsonb_array_elements_text(case when jsonb_typeof(answers -> 'know') = 'array' then answers -> 'know' else '[]' end) x) as skills,
  (select string_agg(x, ', ') from jsonb_array_elements_text(case when jsonb_typeof(answers -> 'goals') = 'array' then answers -> 'goals' else '[]' end) x) as goals,
  (select string_agg(x, ', ') from jsonb_array_elements_text(case when jsonb_typeof(answers -> 'cats') = 'array' then answers -> 'cats' else '[]' end) x) as activities,
  (select string_agg(x, ', ') from jsonb_array_elements_text(case when jsonb_typeof(answers -> 'values') = 'array' then answers -> 'values' else '[]' end) x) as priorities,
  profile_type as profile,
  result_snapshot #>> '{careers,0,id}' as career_1, result_snapshot #>> '{careers,1,id}' as career_2, result_snapshot #>> '{careers,2,id}' as career_3
from submissions where quiz_id = 'diagnostic';
