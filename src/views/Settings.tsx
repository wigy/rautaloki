import type { Ctx } from '../App.tsx'
import { BW_PER_WEEK_MAX } from '../../shared/sessions.ts'
import { ROUTINES } from '../../shared/stretching.ts'
import type { User } from '../../shared/types.ts'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

function PerWeek({
  label,
  max,
  value,
  onChange,
}: {
  label: string
  max: number
  value: number
  onChange: (n: number) => void
}) {
  return (
    <div className="per-week" role="radiogroup" aria-label={`${label} times a week`}>
      {Array.from({ length: max + 1 }, (_, n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          className={value === n ? 'active' : ''}
          onClick={() => onChange(n)}
        >
          {n}
        </button>
      ))}
    </div>
  )
}

export function Settings({ user, update }: Ctx) {
  const rest = user.restDays ?? []
  const toggle = (day: number) =>
    update((u) => {
      const now = u.restDays ?? []
      const next = now.includes(day) ? now.filter((d) => d !== day) : [...now, day].sort((a, b) => a - b)
      return { ...u, restDays: next }
    })
  const setBodyweight = (n: number) => update((u): User => ({ ...u, bodyweightPerWeek: n }))
  const chosen = user.stretchRoutines ?? []
  const toggleRoutine = (id: string) =>
    update((u) => {
      const now = u.stretchRoutines ?? []
      const next = now.includes(id) ? now.filter((r) => r !== id) : ROUTINES.map((r) => r.id).filter((r) => r === id || now.includes(r))
      return { ...u, stretchRoutines: next }
    })

  return (
    <>
      <section className="card">
        <h2>Body weight</h2>
        <p className="muted small">
          Times a week. They are spread evenly over the week, resting days left out, and the next day to do is planned
          for those days until that many are done this week.
        </p>
        <PerWeek label="Body weight" max={BW_PER_WEEK_MAX} value={user.bodyweightPerWeek ?? 0} onChange={setBodyweight} />
      </section>
      <section className="card">
        <h2>Stretching</h2>
        <p className="muted small">
          Each routine chosen is planned once a week, on days spread evenly over the week, resting days included. One
          not done on its day waits until next week.
        </p>
        <ul className="toggles">
          {ROUTINES.map((r) => (
            <li key={r.id}>
              <label className="toggle">
                <span>{r.name}</span>
                <input type="checkbox" role="switch" checked={chosen.includes(r.id)} onChange={() => toggleRoutine(r.id)} />
              </label>
            </li>
          ))}
        </ul>
      </section>
      <section className="card">
        <h2>Resting days</h2>
        <p className="muted small">No body weight training is planned on these days.</p>
        <ul className="toggles">
          {DAYS.map((name, i) => (
            <li key={name}>
              <label className="toggle">
                <span>{name}</span>
                <input type="checkbox" role="switch" checked={rest.includes(i)} onChange={() => toggle(i)} />
              </label>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
