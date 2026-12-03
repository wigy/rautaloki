# Rautaloki

Weight training log for a few users. Each exercise is trained in **cycles**: a program of
weekly schemes (e.g. *Original*: 4 × "10 x 10", 2 × "2 x MAX", 3 × "4 x 10", TEST)
run from the exercise's **old best**, ending in a test week that sets the new best.

<p>
  <img src="docs/screenshots/training.webp" width="260" alt="Lifts: this week's weight and plates per cycle">
  <img src="docs/screenshots/timer.webp" width="260" alt="Spoken set timer during a lift">
  <img src="docs/screenshots/how-to.webp" width="260" alt="Form instructions on the training card">
</p>
<p>
  <img src="docs/screenshots/new-cycle.webp" width="260" alt="New cycle: picking the muscle group">
  <img src="docs/screenshots/history.webp" width="260" alt="History of one exercise with its best over time">
  <img src="docs/screenshots/records.webp" width="260" alt="Records by muscle group">
</p>
<p>
  <img src="docs/screenshots/body.webp" width="260" alt="Body weight days with the last repeats per exercise">
  <img src="docs/screenshots/bodyweight-timer.webp" width="260" alt="Body weight interval timer during work">
  <img src="docs/screenshots/bodyweight-how-to.webp" width="260" alt="Pictured how-to of a body weight day">
</p>
<p>
  <img src="docs/screenshots/stretch.webp" width="260" alt="A static stretching routine">
  <img src="docs/screenshots/stretching.webp" width="260" alt="Stretching timer during a hold">
  <img src="docs/screenshots/stopwatch.webp" width="260" alt="Stopwatch that calls out the minutes">
</p>

Screenshots show the made-up example user from `fixtures/`.

## Running

```bash
npm install
cp -r fixtures data   # first time only: reference data and an example user
npm run dev     # API on :8910 (node --watch) + Vite UI on :5173, proxied
npm run build   # typecheck + build the UI into dist/
npm start       # production: one process on :8910 serving dist/ and the API
npm test        # rule tests on fixtures/, plus a consistency check of data/ if present
```

Node ≥ 24 runs the TypeScript server directly (type stripping), so only the UI
has a build step. Settings are env vars: `PORT` (8910), `HOST` (0.0.0.0),
`RAUTALOKI_DATA` (./data), `GOOGLE_CLIENT_ID` (required for logging in), `EXERCISE_FEED_KEY`
(optional, enables the feed below).

Users log in with their **Google account** (Google Identity Services, redirect mode:
Google posts the signed ID token to `/api/login/google`, which the server verifies against
Google's public keys with no extra dependencies). Set `GOOGLE_CLIENT_ID` to an OAuth
client of type *Web application* in Google Cloud Console, with these in it:

- Authorized JavaScript origins: `https://rautaloki.dataplug-oy.com`, and for development
  `http://localhost` and `http://localhost:5173`
- Authorized redirect URIs: `https://rautaloki.dataplug-oy.com/api/login/google` and
  `http://localhost:5173/api/login/google`

Google allows plain HTTP only on localhost, so on a phone use the HTTPS site.

`data/logins.json` maps each Google email to a user id; that is the only thing that
connects an account to its data. A Google account that is not linked yet gets a new, empty
user named after the account (with a number if the name is taken), so signing up still
needs no invitation. Link an existing user to an account from the shell, which also ends
the user's sessions made with a previous email:

```bash
node server/link.ts <email> <name>   # RAUTALOKI_DATA as for the server; no arguments lists the links
```

The session is an HttpOnly cookie holding a token signed with `data/secret` (created on
first start; deleting it logs everyone out) over the user id and the linked email, and it
is also marked Secure when the request arrives through an HTTPS proxy
(`X-Forwarded-Proto: https`).

**Try the demo** on the login screen needs no account: it signs in as the user `demo`, reset
each time from the made-up example user in `fixtures/` with its dates moved by whole weeks so
its latest entry falls in last week (`shared/demo.ts`). The id `demo` is reserved, and the
demo cannot be deleted. Google Play's reviewers use it too.

Tapping the name in the header opens the account screen: log out, the privacy policy
(`public/privacy.html`), and *Delete account*, which after a confirmation removes the
user's file and Google link for good.

### Exercise feed for planner

`GET /api/feed?email=<address>&from=YYYY-MM-DD&to=YYYY-MM-DD` gives a user's training as
all-day calendar events for [planner](https://github.com/wigy/planner)'s Exercises calendar
(`shared/feed.ts`). It is server to server: set `EXERCISE_FEED_KEY` here and the same key in
planner, which sends it as `Authorization: Bearer <key>`. Without the key, or for an email
that is not linked, the answer is 404.

- a lift result with its entry date: that day, or the time it ran if done through the timer
- results without a date (the history from the sheets): one event over the finished cycle
- the weeks an unfinished cycle has left: one Monday-Sunday event per program week from
  this week on (from next week if the cycle already had an entry this week), planned, with
  this week's proposal or later weeks' plan × the best performance so far; TEST weeks
  carry no weight
- body weight and stretching sessions: their day, or the time they ran if done through the
  timer; skipped weeks are left out
- today's body weight day, planned, when one is due: today is one of the days the user's
  body weight sessions a week are spread over (see Settings), none is done today, and fewer
  than that many are done this week. It is the day after the one done last (after the last
  day, the first again; Day 1 if none), also across weeks, at the level the Body tab proposes
- today's stretching routine, planned, when one is due: each routine chosen in Settings
  once a week, on its day (see Settings), unless already done this week; one not done on
  its day waits until next week. With the hold the Stretch tab proposes

An event has `allDay`: when true, `start` and `end` are dates (`end` exclusive), otherwise
ISO instants.

### Docker

```bash
docker build -t rautaloki .
docker run -d -p 8910:8910 -v "$PWD/data:/data" -e GOOGLE_CLIENT_ID=... rautaloki
```

The image runs as uid 1000 with the data in `/data`. Put it behind an HTTPS proxy
before exposing it to the internet.

### Android app

The app is installable from the browser (web app manifest and a service worker that lets
it start offline), and is published on Google Play by Dataplug Oy as a Trusted Web
Activity. See [android/README.md](android/README.md) for building and publishing it.

## Data

Plain JSON files with no database. **`data/` is not in git**: it is personal, and this
repository is public. Back it up separately. `fixtures/` holds the same reference files
and a made-up example user, for tests and for starting fresh.

The server rewrites a whole file atomically (temp file + rename) and is their only
writer, so run one instance only.

| File | Content |
|---|---|
| `data/catalog.json` | exercises: main/other muscles, equipment, level, reference URL |
| `data/programs.json` | programs: per week a scheme and a percentage of the old best |
| `data/weights.json` | loadable weights per equipment kind with the plates that make them |
| `data/users/<id>.json` | one user: name, all their cycles, timer tempo per exercise, body weight and stretching sessions, and settings |
| `data/logins.json` | Google account email → user id, never sent to the UI |
| `data/secret` | the key session cookies are signed with |

A cycle stores `scores`, one per program week: kg lifted, `"-"` for a skipped
week, `null` for not done yet, and beside them `scored`, the date each one was
entered (missing in data from before it was kept), and `timed`, when each week ran as a
`{start, end}` of ISO instants, for the weeks done through the timer (null otherwise). Records, improvements and the next proposal are
derived from these, never stored. Saves carry the file's ETag (`If-Match`), so a
stale tab gets a 412 instead of overwriting another device's entry.

Body weight and stretching sessions are kept beside the cycles as `sessions`: the date, the
day or routine, its seconds (work per interval, or seconds per hold) and the exercises
actually performed, each with the repeats counted over all rounds or `null`, and `span`,
when it ran, if it was done through the timer. Their
exercises, days and routines are fixed in code (`shared/bodyweight.ts`,
`shared/stretching.ts`), so they need no file in `data/`.

New users are created at their first Google login as `data/users/<id>.json`, with the id
derived from the name.

## Rules

All in `shared/training.ts`:

- **target** for week *w* = old best × program % of week *w*, rounded to the nearest 0.5 kg
- **performance** of a done week = kg lifted / that week's target
- **proposal** for the current week = target × best performance so far + adjustment, rounded to the nearest 0.5 kg
- **adjustment** is set with − / +, each tap moving the shown load to the next lighter or
  heavier loadable weight, so a tap always changes it even where loads are more than
  0.5 kg apart or the plan is below the empty bar
- **load** = the heaviest weight in the equipment's table not above the proposal,
  shown as the plates to put on. Barbell 7 kg, dumbbell handle 1 kg; equipment
  kind is chosen from the catalog in this order: Barbell, Dumbbells (pair),
  Dumbbell (single), other
- **new best** = max(old best, test result); a skipped test keeps the old best
- **training week** runs Monday 00:00 to Sunday 24:00. Dates are reckoned in
  `TIME_ZONE` (Europe/Helsinki), not the device's zone. A cycle whose latest entry,
  result or skip, falls in the current week is shown below the others, dimmed and
  ticked, with every control still usable

## Today

The *Today* tab, the front page, shows this week as planner's calendar gets it from the
exercise feed (`shared/feed.ts`): first what to do, this week's lifts and the body weight
day and stretching routine due today by the settings below; then what is done this week,
newest first, dimmed and ticked. A body weight session done today moves from the top to
there. Tapping an item opens its tab.

## Timer

The ▶ Timer button on a training card runs the week's sets and speaks the calls aloud
(browser speech synthesis, English), with the timings of the old time2xercise timer
(`shared/timer.ts`): 15 s to get ready, a "lift" per repeat every 5 s (3 s when *fast*,
7 s for doubles) with the last three counted down "3, 2, 1", "relax" at the end of a
set, and the next round announced 6 s before a rest ends. Rest is 1 min in 10-set work,
3 min for singles and MAX sets, otherwise 2 min. MAX and TEST sets run until *Set done*
is tapped. The screen is kept on while the timer is open.
The tempo is set per exercise with − / + on the timer, before the start or while it runs,
in steps of 25 % of normal speed (50 % to 325 %); a change mid-set keeps the lifter on the
same repeat. It is kept in the user's file as `tempo`, by exercise id. With a keyboard,
p or space pauses and + / − change the tempo. *Done* on the final screen saves the
weight in the entry field, like the card's Done button.

## Body weight

The *Body* tab runs the five days of the old time2xercise "Fitness" body weight timer
(`shared/bodyweight.ts`, `shared/intervals.ts`): each day is three rounds of its 3-5
exercises, each a one minute interval of work and rest, with a minute between rounds.
The level is work:rest, from 30:30 to 60:00 in 5 s steps, set with − / + and proposed
from the last session of that day (else of any day). The timer says the next exercise in
each rest, "go" at the start, and counts the last three seconds; at 60:00 there is no rest
and the next exercise is called by name. An exercise counts as performed once its work
has run 3 s; at the end the repeats of each performed one can be entered (optional, none
for holds), and *Save* stores the session. *Log without timer* records one by hand.
The days are listed in the order to do them, from the one after the day done last
(`bwDayOrder` in `shared/sessions.ts`). Days done in the current round, from Day 1 up to
that day, even in an earlier week, or done this week go below the others, dimmed and
ticked, as cycles do; after Day 5 a new round starts.
Every exercise has a picture (`src/assets/icons/ex-bw-*.webp`), shown in the list, the
how-to and the timer.

## Stretching

The *Stretch* tab has guided routines (`shared/stretching.ts`), following the usual advice:

- **Warm-up**: dynamic moves before lifting (30 s each, 20 s per side), because long
  static holds right before lifting lower strength and power a little, while a dynamic
  warm-up does not.
- **Full body** and **Hips and back**: static stretches after training or on a rest day,
  held at mild tension, 2 holds per side alternating sides, so about 60 s per muscle group
  at the default 30 s hold (15-60 s with − / +). At least 2-3 days a week; daily is best.

Each stretch has a picture (`src/assets/icons/stretch-<id>.webp`) in the list, the how-to
and the timer.

Sources: ACSM's [stretching and flexibility guidelines](https://www.acsm.org/blog-detail/acsm-certified-blog/2021/03/18/stretching-and-flexibility-guidelines-update),
Simic et al. 2013, [Does pre-exercise static stretching inhibit maximal muscular performance?](https://pubmed.ncbi.nlm.nih.gov/22316148/),
Behm & Chaouachi 2011, [A review of the acute effects of static and dynamic stretching on performance](https://pubmed.ncbi.nlm.nih.gov/21373870/).

## Settings

The ⚙ button in the header opens the settings, kept in the user's file:

- **Body weight**, 0-5 times a week (`bodyweightPerWeek`, missing is 0)
- **Stretching**, a toggle for each routine to do once a week (`stretchRoutines`, routine ids)
- **Resting days**, a Monday-Sunday toggle each (`restDays`, 0 = Monday … 6 = Sunday)

The exercise feed, and with it the Today tab, plans the sessions on days spread evenly over the week from Monday:
3 times is Monday, Wednesday and Friday. Body weight leaves out the resting days (3 times
with Monday and Sunday resting is Tuesday, Wednesday and Friday) and plans nothing once
that many sessions are done this week. Stretching does not leave out resting days; the
routines chosen take the days in the Stretch tab's order (all three: Warm-up Monday, Full
body Wednesday, Hips and back Friday).

## Stopwatch

The ⏱ button in the header opens a plain stopwatch: Start, Stop (and Continue), Reset.
It says only the whole minutes, "1 minute", "2 minutes", and so on, and stores nothing.
