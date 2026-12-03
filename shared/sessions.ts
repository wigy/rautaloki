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

export const BW_PER_WEEK_MAX = 5

/**
 * The days of the week (0 = Monday … 6 = Sunday) planned for `times` sessions, spread
 * evenly over the days available, from Monday on: 3 of all 7 days is Monday, Wednesday,
 * Friday. Never more than the days available.
 */
export function plannedDays(times: number, available: number[]): number[] {
  const n = Math.min(times, available.length)
  return Array.from({ length: n }, (_, i) => available[Math.floor((i * available.length) / n)])
}

/** How many sessions of a kind were done in the training week of `today`. */
function countThisWeek(sessions: Session[], today: string): number {
  const week = weekStart(today)
  return sessions.filter((s) => weekStart(s.date) === week).length
}

/**
 * The body weight day to do today, if one is due: today is one of the days the user's
 * sessions a week (`bodyweightPerWeek`) are spread over, resting days left out; no body
 * weight session is done today; and fewer than that many are done this week.
 * The day is the one after the day done last, by date and then by order of entry, going
 * from the last day back to the first; it carries over from one week to the next.
 */
export function bodyweightDue(user: User, today: string): BwDay | null {
  const times = user.bodyweightPerWeek ?? 0
  const available = [0, 1, 2, 3, 4, 5, 6].filter((d) => !(user.restDays ?? []).includes(d))
  if (!plannedDays(times, available).includes(weekday(today))) return null
  const sessions = sessionsOf(user, 'bodyweight')
  if (sessions.some((s) => s.date === today)) return null
  if (countThisWeek(sessions, today) >= times) return null
  return BW_DAYS[(lastBwDay(sessions) + 1) % BW_DAYS.length]
}

/** Index in BW_DAYS of the body weight day done last, by date and then by order of entry; -1 if none. */
function lastBwDay(sessions: Session[]): number {
  if (sessions.length === 0) return -1
  const last = sessions.reduce((a, s) => (s.date >= a.date ? s : a))
  return BW_DAYS.findIndex((d) => d.id === last.plan)
}

/**
 * The body weight days in the order to do them: from the one after the day done last,
 * round to that day itself. Days done in the current round (from Day 1 up to the day done
 * last, which may be in an earlier week) or done this week count as done and go below the
 * others, still in that order. After the last day a new round starts and none is done.
 */
export function bwDayOrder(user: User, today: string): { day: BwDay; done: boolean }[] {
  const sessions = sessionsOf(user, 'bodyweight')
  const last = lastBwDay(sessions)
  const round = last === BW_DAYS.length - 1 ? -1 : last
  const order = BW_DAYS.map((_, i) => BW_DAYS[(last + 1 + i) % BW_DAYS.length]).map((day) => ({
    day,
    done: BW_DAYS.indexOf(day) <= round || doneThisWeek(sessions, day.id, today),
  }))
  return [...order.filter((d) => !d.done), ...order.filter((d) => d.done)]
}

/**
 * The stretching routine to do today, if one is due. Each routine the user chose
 * (`stretchRoutines`) is planned once a week, in the order of ROUTINES, on days spread
 * evenly over the whole week, resting days included, as stretching suits them: all three
 * are Monday, Wednesday and Friday. A routine already done this week is not planned again;
 * one not done on its day is skipped until next week.
 */
export function stretchDue(user: User, today: string): Routine | null {
  const chosen = ROUTINES.filter((r) => (user.stretchRoutines ?? []).includes(r.id))
  const slot = plannedDays(chosen.length, [0, 1, 2, 3, 4, 5, 6]).indexOf(weekday(today))
  if (slot < 0) return null
  const r = chosen[slot]
  return doneThisWeek(sessionsOf(user, 'stretch'), r.id, today) ? null : r
}
