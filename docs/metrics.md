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
| Does it help to decide? | `useful_yes` / (`useful_yes` + `useful_no`) |
| Does the AI hold? | `ai_fallback` / (`ai_ok` + `ai_fallback`), `tool_fail` / (`tool_ok` + `tool_fail`), `ai_capped` |

```sql
select name, sum(n) from metrics where day > current_date - 30 group by name order by name;
```

**Limits.** Events are counted, not people: one person can count several times, and anyone can send events. People who answer
"useful" or give an opinion are not representative. Under about 100 finished assessments, a percentage means little.

**Testing a change.** Write the expected effect and the counter first. Compare four full weeks before and after, one change at a
time. A difference can come from the audience: treat it as a clue, not a proof.
