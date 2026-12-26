# How careers are matched

The ranking and the profile type come from one calculation (`src/engine/score.ts`, `profile.ts`). The reader-facing
explanation is `public/methode.html`: change both together.

## Ratings: `content/seed/career-match.json`

One entry per published career, rated from its page (week, skills, typical job ad), never from the title alone.

| Key | Values |
|---|---|
| `cats` | activities of the week: 3 core, 2 regular, 1 occasional |
| `fields` | research fields: 2 natural background, 1 credible one, absent = foreign |
| `style` | ways of working: 2 dominant, 1 present |
| `risk` | 1 very stable, 2 ordinary permanent job, 3 changing priorities, 4 a bet |
| `skills` | option ids of the « know » question: `core` required, `plus` appreciated |

The file ships with the code. In `careers.json`, `categories` must be the activities rated 2 or 3, and `fields` the rated
fields (`["any"]` when all of them are): `tests/engine/match.test.ts` checks it.

## Adding a career

1. Write its page in `content/careers/<id>.json` and its entry in `careers.json`.
2. Rate it in `career-match.json`.
3. Run `npx vitest run tests/engine`. The tests fail when a career is not rated, when two careers are described
   identically, or when the person made for a career does not get it in the top 5.

## Three separate answers: interest, readiness, effort

- **Interest** (`fit.ts`): activities, directions, values, way of working, risk. No qualification enters.
- **Readiness** (`access.ts`): experience, team, degree, title, speciality, field, key skills, French, compared with
  `content/seed/career-access.json`. No preference enters. Status: `ready`, `prepare`, `longer`, `unknown`. An answer that is
  missing gives `unknown`, never a favourable guess.
- **Effort**: months estimated from what is missing, shown as weeks, months or a year and more.

Each entry of `career-access.json` quotes the sentence of the career page it rests on, and a test checks the sentence is there.
`bridge` lists the careers to go through first: a `longer` career never appears without explanation, never comes first when
another one is worth showing, and only one can be among the first three. A career resting on a diploma the person has not
said they hold (`credential.always`, or `credential.title` when the job is named after it) never comes first either;
`credential.covers` lists the other diplomas or disciplines that satisfy it.

`entry: open` must rest on an ad that accepts beginners, never on a general job sheet (tested). `postdoc: true` means an ad
accepts a postdoc as experience: only then does a postdoc replace the missing years.

**First post** (`firstPost` in `fit.ts`). When experience is missing, `fit.first` names the job to look for: the career itself if
its ads ask for one year at most, otherwise a neighbour within reach among its bridges, then among theirs. `q` is the title to
type in a job board. The page shows « Par un premier poste » instead of « après une préparation ciblée », and opens the
beginner ads on Apec for people in France.

A new career needs an entry in `career-access.json` too: the tests fail without it.

## Follow-up questions

Four answers decide what is within reach and are asked on the screen they belong to, only when they matter, always optional:
working French (people in France), time to train (studies or contract over within six months), speciality (fields where two or
more are named by a career, `specialtiesByField`), team managed (two years outside academia or more). Changing the answer above
drops the follow-up. The panel « Préciser mon résultat » keeps them, with diplomas and mobility.

In France without working French, a career spent mostly writing or talking with people (`cats` writing, communication or
partnerships at 3) loses 12 points (`LANGUAGE_PENALTY`). This is a judgement, not a figure read in the ads.

Career breaks are not asked: nothing in the ranking or the plan would use the answer.

## What does not change the ranking

Country (French resources, a warning outside France), mobility (a warning on the card) and the free text. The deadline sets the
pace of the plan. No minimum salary is asked: the ads rarely publish one, so there is nothing to compare it with.
