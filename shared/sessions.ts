// Body weight and stretching sessions in the user's file: what to propose next time and
// how to record a session, kept apart from the weight lifting cycles.

import { BW_DAYS, BW_WORK_MAX, BW_WORK_MIN, BW_WORK_STEP, type BwDay } from './bodyweight.ts'
import { HOLD_DEFAULT, HOLD_MAX, HOLD_MIN, HOLD_STEP, ROUTINES, type Routine } from './stretching.ts'
import { weekStart } from './training.ts'
import type { Performed, Session, Span, User } from './types.ts'

export function sessionsOf(user: User, kind: Session['kind']): Session[] {
  return (user.sessions ?? []).filter((s) => s.kind === kind)
}

/** The latest session of a plan, by date and then by order of entry. */
export function lastOf(sessions: Session[], plan: string): Session | undefined {
  let last: Session | undefined
  for (const s of sessions) if (s.plan === plan && (!last || s.date >= last.date)) last = s
  return last
}

/** Work seconds for a body weight day: as last time on that day, else on any day, else 30:30. */
export function proposedWork(sessions: Session[], plan: string): number {
  const last = lastOf(sessions, plan) ?? sessions.reduce<Session | undefined>((a, s) => (!a || s.date >= a.date ? s : a), undefined)
  return last ? clamp(last.seconds, BW_WORK_MIN, BW_WORK_MAX) : BW_WORK_MIN
}

/** Seconds per hold for a static routine: as last time, else 30. */
export function proposedHold(sessions: Session[], plan: string): number {
  const last = lastOf(sessions, plan)
  return last ? clamp(last.seconds, HOLD_MIN, HOLD_MAX) : HOLD_DEFAULT
}

export function stepWork(work: number, dir: 1 | -1): number {
  return clamp(work + dir * BW_WORK_STEP, BW_WORK_MIN, BW_WORK_MAX)
}

export function stepHold(hold: number, dir: 1 | -1): number {
  return clamp(hold + dir * HOLD_STEP, HOLD_MIN, HOLD_MAX)
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n))
}

/** The latest counted repeats of an exercise, with the work seconds they were done at. */
export function lastReps(sessions: Session[], exercise: string): { reps: number; seconds: number; date: string } | null {
  let best: { reps: number; seconds: number; date: string } | null = null
  for (const s of sessions) {
    const p = s.exercises.find((e) => e.id === exercise && e.reps !== null)
    if (p && (!best || s.date >= best.date)) best = { reps: p.reps!, seconds: s.seconds, date: s.date }
  }
  return best
}

export function doneThisWeek(sessions: Session[], plan: string, today: string): boolean {
  const week = weekStart(today)
  return sessions.some((s) => s.plan === plan && weekStart(s.date) === week)
}

/** A new session with an id unique in the user's file. */
export function newSession(
  user: User,
  kind: Session['kind'],
  plan: string,
  date: string,
  seconds: number,
  exercises: Performed[],
  span?: Span,
): Session {
  const ids = new Set((user.sessions ?? []).map((s) => s.id))
  const base = `${date}-${plan}`
  let id = base
  for (let n = 2; ids.has(id); n++) id = `${base}-${n}`
  return { id, kind, plan, date, seconds, exercises, ...(span && { span }) }
}

export function addSession(user: User, session: Session): User {
  return { ...user, sessions: [...(user.sessions ?? []), session] }
}

export function removeSession(user: User, id: string): User {
  return { ...user, sessions: (user.sessions ?? []).filter((s) => s.id !== id) }
}

/** Day of the week of a date, 0 = Monday … 6 = Sunday. */
export function weekday(date: string): number {
  return (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7
}

export function isRestDay(user: User, date: string): boolean {
  return (user.restDays ?? []).includes(weekday(date))
}

/**
 * The body weight day to do today, if one is due: not on a rest day, not when a session is
 * already done today, and only for someone who did body weight in the 7 days before today.
 * The day is the one after the day done last, by date and then by order of entry, going
 * from the last day back to the first; it carries over from one week to the next.
 */
export function bodyweightDue(user: User, today: string): BwDay | null {
  if (isRestDay(user, today)) return null
  const sessions = sessionsOf(user, 'bodyweight')
  const weekAgo = addDays(today, -7)
  if (sessions.some((s) => s.date === today)) return null
  if (!sessions.some((s) => s.date >= weekAgo && s.date < today)) return null
  const last = sessions.reduce((a, s) => (s.date >= a.date ? s : a))
  const i = BW_DAYS.findIndex((d) => d.id === last.plan)
  return BW_DAYS[(i + 1) % BW_DAYS.length]
}

/**
 * The stretching routine to do today, if one is due: not when a stretching session is
 * already done today, and only for someone who stretched in the 7 days before today. Rest
 * days count, as stretching suits them. The routine is the one done longest ago (never done
 * first); a tie is broken at random, but the same way all day, so the feed stays put.
 */
export function stretchDue(user: User, today: string): Routine | null {
  const sessions = sessionsOf(user, 'stretch')
  const weekAgo = addDays(today, -7)
  if (sessions.some((s) => s.date === today)) return null
  if (!sessions.some((s) => s.date >= weekAgo && s.date < today)) return null
  const lastDate = (r: Routine) => lastOf(sessions, r.id)?.date ?? ''
  const oldest = ROUTINES.map(lastDate).reduce((a, d) => (d < a ? d : a))
  const ties = ROUTINES.filter((r) => lastDate(r) === oldest)
  return ties[hash(`${user.id}/${today}`) % ties.length]
}

/** A non-negative 32-bit hash (FNV-1a) of a string. */
function hash(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return h >>> 0
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}
