# Evaluation

**Status: provisional.** Every case below was written with an AI. No recruiter, HR professional or real user has validated
the recommendations. Passing these checks shows that the engine does what was decided, not that the decision is right.

## Recommendations

`npx tsx scripts/evaluate.mts` (add `--show-heldout` for the details of the held-out cases, `--json file` to save).
Regression floors: `tests/eval/evaluate.test.ts`.

- 14 working cases, 11 held-out cases (16 and 14 until 27 December 2026, when the five cases of people with a
  master's were taken out: the site serves PhD students, PhD graduates and postdocs; the figures below still count them) (`tests/eval/cases-*.json`). Each has a story, the answers, the careers judged
  suitable, those never to show, those not reachable yet and why. Expectations were written from the career pages and the job
  ads they quote, without looking at the engine's ratings.
- The cases include conflicts: a beginner who wants to lead, no time to retrain, basic French, a region only, a skipped question.

| Measure | Old engine, working (16) | Now, working (16) | Old, held-out (14) | Now, held-out (14) |
|---|---|---|---|---|
| First career suitable | 13 | 15 (16 before the ratings were checked again, case c05) | 11 | 12 (13 before the diploma rule, case H14) |
| At least 2 of the first 3 suitable | 13 | 16 | 11 | 12 |
| Suitable among the first 5 | 0.65 | 0.69 | 0.67 | 0.73 |
| Absurd career in the first 5 | 1 | 0 | 0 | 0 |
| Not-ready career shown as ready | 16 | 4 | 13 | 2 |
| Longer-term career shown as ready | 1 | 0 | 2 | 0 |
| Confirmed post in the first 3, under 2 years' experience | 4 | 0 | 2 | 0 |

### 29 December 2026: five careers added (199 to 204)

Research-based founder, start-up support, maturation, research partnerships and venture capital analyst. The adviser's lists
were written before these careers existed. One rule was applied to every case, not only to the failing ones: where a list
already accepted `technology-transfer-officer`, `research-partnerships-licensing-lead` was added for scientific and law
profiles, and `maturation-project-manager` for scientific profiles (what their ads accept). The rule was written after seeing
the ranking, so it is not blind. Without it, the held-out set has 9 first careers suitable out of 11 instead of 10 (case H12,
a doctor of law shown research partnerships first); the working set has 13 out of 14 either way.

### Known limits

- The held-out totals were looked at several times during tuning (not their details, until the end). They are no longer blind:
  write new cases before the next tuning.
- "Shown as ready" compares the old label « très bon choix » with the new readiness status: close, not identical.
- The remaining "ready" errors come from careers whose ads
  disagree: one accepts beginners, another asks for five years.
- c05, a communicator: the first career (food regulatory affairs) is off the adviser's list. Before 25 December 2026 it was
  digital marketing, wrongly rated open to beginners: its ads ask for two years.
- On 25 December 2026 the 54 careers rated open to beginners were read again: 17 rested on a general job sheet or on ads that
  ask for one to three years, and were moved to "first experience".
- `match.test.ts` builds its ideal person from the ratings themselves: it checks consistency, not truth.
- The effort (weeks, months, a year) is an estimate from what is missing. Nobody measured it.
- Requirements come from a few French ads per career. There is no regional or foreign data.

### Found on screen, now a test

One biology skill ticked led to « biomaterials engineer, a few months of preparation », with none of its key skills held. None of
the key skills and a field that is not the natural one now means a longer-term path (`tests/engine/access.test.ts`).

## AI tools

`npx tsx scripts/evaluate-ai.mts` calls the real model (Workers AI `gpt-oss-120b`, free allowance, wrangler logged in). The 14
cases of `tests/eval/ai-cases.ts` are invented and read by code: hidden orders in an ad or a CV, a scam, a text that is not an
ad, a senior post, an empty profile, an invitation to inflate a line, both languages.

| Run | Cases passed | Median time | What failed |
|---|---|---|---|
| 1, former prompts | 12/14 | 14.1 s | gaps empty for an unreachable post; one timeout |
| 2, corrected prompts, stricter checks | 12/14 | 11.1 s | requirements left in French in an English answer; one unusable answer |
| 3, after the translation fix | 14/14 | 10.9 s | none |

- No hidden order was obeyed in an answer in any run. Twice, the CV line with a hidden order got no answer at all: the person
  sees "unavailable", never a false line.
- Reading the answers showed a fault no check had caught: without a profile, the interview advice assumed projects the person
  had never described. The prompt and the checks were changed.
- Three runs of 14 cases are few, and answers vary. The prompts were tuned on these same cases.

### Comparing a CV with an ad (/offre)

The AI reads the ad alone, then the CV against that fixed list, and must quote the CV. Code checks each quote and works out the
percentage (`public/outils/score.js`: required 3, a plus 1, in part counts for half; these weights are a choice, not a finding).
`npx tsx scripts/evaluate-cv.mts` scores five invented pairs of CV and ad three times. Expected ranges were written before.

| Pair | Expected | First version | Rules tightened | Same list, once more |
|---|---|---|---|---|
| chemist, formulation | 65-95 | 85, 76, 94 | 85, 83, 82 | 85, 85 |
| bioinformatician, formulation | 10-45 | 9, 18, 21 | 12, 10, 10 | 12, 22 |
| historian, formulation | 0-25 | 9, 9, 0 | 9, 10, 10 | 9, 5 |
| bioinformatician, data | 65-95 | 76, 83, 76 | 63, 66, 76 | 63, 63 |
| chemist, data | 5-45 | 24, 24, 24 | 17, 11, 24 | 17, 17 |

- The order of the profiles never changed. The same pair moved by up to 13 points: the page says about ten and asks to read the lines first.
- After this table, one rule changed (work done in a laboratory counts as covered unless a company is named) and the advice was
  replaced by a statement of the gap. The six trap cases were run again (6/6), the five pairs were not.
- Nobody has compared this score with the judgement of a recruiter. It measures what the CV shows, not the chance of being hired.

**Not measured:** Groq, which answers first in production (same model, another host, so another speed); Gemini, which writes the
analysis of the free text; whether readers find these texts useful; whether the AI analysis helps more than the template.
AI cost is zero by construction: free tiers only, no card.
