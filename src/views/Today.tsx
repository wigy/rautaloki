import { addDays, exerciseFeed, type FeedEvent } from '../../shared/feed.ts'
import { TIME_ZONE, today, weekStart } from '../../shared/training.ts'
import type { Ctx, View } from '../App.tsx'

// The front page: the same plan as the exercise feed for planner's calendar, for this week.
// What is due comes first: this week's lifts and today's body weight and stretching, as the
// settings plan them. What is done this week goes below, dimmed and ticked, newest first.

const VIEW: Record<FeedEvent['kind'], View> = {
  lift: 'training',
  cycle: 'training',
  bodyweight: 'bodyweight',
  stretch: 'stretch',
}

const KIND: Record<FeedEvent['kind'], string> = {
  lift: 'Lift',
  cycle: 'Lift',
  bodyweight: 'Body',
  stretch: 'Stretch',
}

const WEEKDAY = new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' })
const SHORT_DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' })
const TIME = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: TIME_ZONE })

const dayMonth = (date: string) => {
  const [, m, d] = date.split('-').map(Number)
  return `${d}.${m}.`
}

/** When a done event was: the day, and the time it started when it ran through a timer. */
function doneWhen(e: FeedEvent, now: string): string {
  const date = e.allDay ? e.start : today(new Date(e.start))
  const day = date === now ? 'Today' : SHORT_DAY.format(new Date(`${date}T00:00:00Z`))
  return e.allDay ? day : `${day} ${TIME.format(new Date(e.start))}`
}

export function Today(ctx: Ctx) {
  const now = today()
  const { events } = exerciseFeed(ctx.user, ctx.data, now, weekStart(now), addDays(now, 1))
  const todo = events.filter((e) => e.status === 'planned')
  const done = events.filter((e) => e.status === 'done').reverse()
  const unset = !ctx.user.bodyweightPerWeek && !ctx.user.stretchRoutines?.length

  return (
    <>
      <h2 className="today-head">
        {WEEKDAY.format(new Date(`${now}T00:00:00Z`))} <span className="muted">{dayMonth(now)}</span>
      </h2>
      {todo.length ? (
        <ul className="today-list">
          {todo.map((e) => (
            <Item key={e.id} event={e} when={e.kind === 'lift' ? 'This week' : 'Today'} go={ctx.go} />
          ))}
        </ul>
      ) : done.length ? (
        <p className="empty today-empty">All done for now.</p>
      ) : (
        <GettingStarted go={ctx.go} />
      )}
      {unset && (todo.length > 0 || done.length > 0) && (
        <p className="muted small today-hint">
          Body weight and stretching are planned from the{' '}
          <button className="link" onClick={() => ctx.go('settings')}>
            settings
          </button>
          .
        </p>
      )}
      {done.length > 0 && (
        <>
          <h3 className="today-sub muted">Done this week</h3>
          <ul className="today-list">
            {done.map((e) => (
              <Item key={e.id} event={e} when={doneWhen(e, now)} go={ctx.go} />
            ))}
          </ul>
        </>
      )}
    </>
  )
}

/** Shown when nothing is planned or done: how the page gets filled. */
function GettingStarted({ go }: { go: Ctx['go'] }) {
  return (
    <div className="today-start">
      <p>Nothing planned yet. This page lists what to do this week:</p>
      <ol>
        <li>
          <button className="link" onClick={() => go('new')}>
            Start a lift cycle
          </button>{' '}
          on the Lifts tab. Its weekly sessions show up here.
        </li>
        <li>
          Choose how often to weigh in and which stretches to do in the{' '}
          <button className="link" onClick={() => go('settings')}>
            settings
          </button>
          .
        </li>
        <li>Tap an item to open it, and log it there. What is done moves below.</li>
      </ol>
    </div>
  )
}

function Item({ event: e, when, go }: { event: FeedEvent; when: string; go: Ctx['go'] }) {
  const done = e.status === 'done'
  return (
    <li>
      <button className={`today-item ${done ? 'done' : ''}`} onClick={() => go(VIEW[e.kind])}>
        <span className="today-meta">
          <span className={`today-kind ${e.kind}`}>{KIND[e.kind]}</span>
          <span className="muted small">{when}</span>
          {done && (
            <span className="today-tick" role="img" aria-label="Done">
              ✓
            </span>
          )}
        </span>
        <span className="today-title">{e.title}</span>
        {e.description && <span className="muted small">{e.description}</span>}
      </button>
    </li>
  )
}
