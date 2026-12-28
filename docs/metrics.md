# Counters

One row per day and per name in `metrics` (migration 0006). No identifier, address, career, answer or text. Browsers that send
Do Not Track or Global Privacy Control are not counted. Names are listed in `src/server/metrics.ts`; the endpoint ignores others.

| Question | Calculation |
|---|---|
| Do people finish? | (`done_short` + `done_medium` + `done_long`) / `start` |
| How long until a first result? | the split between `done_short` (under 5 min), `done_medium` (5 to 10) and `done_long` |
| Do the paths miss? | `rejected` / (`fits` + `rejected` + `known`) |
| Do people compare? | `compare` / all `done_*` |
| Do they act? | `action_done` / all `done_*` (actions, not people) |
| Do they come back? | `return` / all `done_*` |
| Do people know better which jobs exist? | `clear_up` / (`clear_up` + `clear_same` + `clear_down`); means of `before_*` and `after_*`, sent together so both cover the same answers |
| Do they discover careers? | `new_yes` / (`new_yes` + `new_no`) |
| Who takes the reminder? | `reminder` / all `done_*` |
| What happens at 90 days? | `bilan` = answers; `b_talk`, `b_apply`, `b_interview`, `b_none` (several possible); `b_job`, `b_search`, `b_study`, `b_academia`, `b_other`; `b_in`, `b_near`, `b_out`, `b_unsure` |
| Does the AI hold? | `ai_fallback` / (`ai_ok` + `ai_fallback`), `tool_fail` / (`tool_ok` + `tool_fail`), `ai_capped` |

```sql
select name, sum(n) from metrics where day > current_date - 30 group by name order by name;
```

**Limits.** Events are counted, not people: one person can count several times, and anyone can send events. People who answer
the optional questions are not representative, there is no comparison group, and people who get a job may answer more often. Under about 100 finished assessments, a percentage means little.

**Published.** `/api/measure` feeds « Est-ce que ça aide ? » on `/methode`: only the number of answers under 30, then every total,
good or bad. `useful_yes` and `useful_no` were asked until 26 December 2026 and are no longer counted.

**Visits.** `public/app/visits.js` sends one page view per page to GoatCounter (dashboard: https://apres-these.goatcounter.com):
public path, referring site, screen width. Never the address bar, which can hold a private link. To tell posts apart, share
`/?utm_campaign=linkedin-january` (lower case letters, digits, dashes).

**Responses.** `docs/analysis/totals.sql` gives the totals of the finished assessments, `docs/analysis/responses.sql` one row per
assessment without link, free text or exact date. Publish totals only, never a group under 10 people (promised on `/privacy`).

**Testing a change.** Write the expected effect and the counter first. Compare four full weeks before and after, one change at a
time. A difference can come from the audience: treat it as a clue, not a proof.
