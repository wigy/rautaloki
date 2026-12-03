import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { addDays, exerciseFeed } from './feed.ts'
import { bwDayOrder } from './sessions.ts'
import type { Cycle, Reference, User } from './types.ts'

const read = <T>(path: string): T => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'))
const ref: Reference = {
  catalog: read('fixtures/catalog.json'),
  programs: read('fixtures/programs.json'),
  weights: read('fixtures/weights.json'),
}
const example = read<User>('fixtures/users/example.json')

// A Wednesday; its training week runs Monday 2026-11-23 to Sunday 2026-11-29.
const TODAY = '2026-11-25'

const cycle = (over: Partial<Cycle>): Cycle => ({
  id: 'c1',
  exercise: 'deadlift',
  program: '5-x-5',
  started: '2026-11-02',
  oldBest: 60,
  scores: [null, null, null, null, null, null],
  add: 0,
  done: false,
  finished: null,
  newBest: null,
  ...over,
})
const user = (cycles: Cycle[], sessions: User['sessions'] = []): User => ({ id: 'u', name: 'U', cycles, sessions })

describe('exercise feed', () => {
  it('plans the weeks still to do as Monday-Sunday events from this week on', () => {
    const { events } = exerciseFeed(user([cycle({ scores: [59.5, 61, null, null, null, null], scored: ['2026-11-10', '2026-11-17', null, null, null, null] })]), ref, TODAY)
    const planned = events.filter((e) => e.status === 'planned')
    expect(planned.map((e) => [e.start, e.end])).toEqual([
      ['2026-11-23', '2026-11-30'],
      ['2026-11-30', '2026-12-07'],
      ['2026-12-07', '2026-12-14'],
      ['2026-12-14', '2026-12-21'],
    ])
    // This week carries the proposal as loaded, like the training card (62.5 kg in the sheets).
    expect(planned[0].title).toBe('Deadlift 5 x 5 · 62.5 kg')
    const done = events.filter((e) => e.status === 'done')
    expect(done.map((e) => [e.title, e.start, e.end])).toEqual([
      ['Deadlift 59.5 kg', '2026-11-10', '2026-11-11'],
      ['Deadlift 61 kg', '2026-11-17', '2026-11-18'],
    ])
  })

  it('starts the plan next week when the cycle already had an entry this week', () => {
    const { events } = exerciseFeed(user([cycle({ scores: [59.5, null, null, null, null, null], scored: ['2026-11-24', null, null, null, null, null] })]), ref, TODAY)
    expect(events.find((e) => e.status === 'planned')?.start).toBe('2026-11-30')
  })

  it('shows undated history as one event over the cycle, and leaves out skipped weeks', () => {
    const c = cycle({ scores: [59.5, '-', 61, 62, 63, 66], done: true, started: '2025-01-06', finished: '2025-02-20', newBest: 66 })
    const { events } = exerciseFeed(user([c]), ref, TODAY)
    expect(events).toEqual([
      expect.objectContaining({ id: 'c1/cycle', title: 'Deadlift: 5 x 5', start: '2025-01-06', end: '2025-02-21', status: 'done', kind: 'cycle' }),
    ])
    expect(events[0].description).toContain('60 → 66 kg')
  })

  it('leaves out the undated results of an unfinished cycle', () => {
    const { events } = exerciseFeed(user([cycle({ started: '2021-11-09', scores: [59.5, 61, null, null, null, null] })]), ref, TODAY)
    expect(events.every((e) => e.status === 'planned' && e.start >= '2026-11-23')).toBe(true)
  })

  it('gives timed workouts their times, and finds them by their day in Helsinki', () => {
    const span = { start: '2026-11-24T21:40:00.000Z', end: '2026-11-24T22:05:00.000Z' } // 23:40-00:05 in Helsinki
    const c = cycle({ scores: [59.5, null, null, null, null, null], scored: ['2026-11-25', null, null, null, null, null], timed: [span, null, null, null, null, null] })
    const session = { ...example.sessions![0], date: '2026-11-25', span }
    const { events } = exerciseFeed(user([c], [session]), ref, TODAY, '2026-11-25', '2026-11-26')
    const done = events.filter((e) => e.status === 'done')
    expect(done.map((e) => [e.title, e.allDay, e.start, e.end])).toEqual([
      ['Deadlift 59.5 kg', false, span.start, span.end],
      ['Body weight, Day 1', false, span.start, span.end],
    ])
    // It began on the 24th in Helsinki, so a range of the 24th alone finds it too.
    expect(exerciseFeed(user([c], [session]), ref, TODAY, '2026-11-24', '2026-11-25').events.filter((e) => e.status === 'done')).toHaveLength(2)
    expect(exerciseFeed(user([c], [session]), ref, TODAY, '2026-11-26', '2026-11-27').events.filter((e) => e.status === 'done')).toHaveLength(0)
  })

  it('lists sessions with the exercises performed', () => {
    const [e] = exerciseFeed(user([], example.sessions!.slice(0, 1)), ref, TODAY).events
    expect(e).toMatchObject({ title: 'Body weight, Day 1', start: '2026-09-07', end: '2026-09-08', kind: 'bodyweight', status: 'done' })
    expect(e.description).toBe('Plank, Lunge 42, Push Up 27, Star Jump 66')
  })

  it('returns only events overlapping the range, with ids unique', () => {
    const all = exerciseFeed(example, ref, TODAY).events
    expect(new Set(all.map((e) => e.id)).size).toBe(all.length)
    const from = '2026-09-01'
    const to = addDays(from, 7)
    const some = exerciseFeed(example, ref, TODAY, from, to).events
    expect(some.length).toBeGreaterThan(0)
    expect(some.length).toBeLessThan(all.length)
    for (const e of some) expect(e.start < to && e.end > from).toBe(true)
  })

  describe('body weight due today', () => {
    const bw = (date: string, plan = 'bw-day-1') => ({ id: `${date}-${plan}`, kind: 'bodyweight' as const, plan, date, seconds: 40, exercises: [] })
    const due = (u: User, today = TODAY) => exerciseFeed(u, ref, today).events.filter((e) => e.id.startsWith('due/'))
    const weekly = (times: number, sessions: User['sessions'] = [], restDays?: number[]): User => ({ ...user([], sessions), bodyweightPerWeek: times, restDays })

    it('plans the day after the one done last, at the last level', () => {
      expect(due(weekly(3, [bw('2026-11-23')]))).toEqual([
        expect.objectContaining({ title: 'Body weight, Day 2', start: TODAY, end: '2026-11-26', allDay: true, status: 'planned', kind: 'bodyweight' }),
      ])
      expect(due(weekly(3, [bw('2026-11-23')]))[0].description).toMatch(/^Level 40:20: /)
      expect(due(weekly(3))[0].title).toBe('Body weight, Day 1')
    })

    it('spreads the times a week evenly over the days not resting', () => {
      const days = (u: User) => [0, 1, 2, 3, 4, 5, 6].filter((d) => due(u, addDays('2026-11-23', d)).length > 0)
      expect(days(weekly(0))).toEqual([])
      expect(days(weekly(1))).toEqual([0])
      expect(days(weekly(2))).toEqual([0, 3])
      expect(days(weekly(3))).toEqual([0, 2, 4])
      expect(days(weekly(5))).toEqual([0, 1, 2, 4, 5])
      expect(days(weekly(3, [], [0, 6]))).toEqual([1, 2, 4])
      expect(days(weekly(5, [], [0, 2, 4]))).toEqual([1, 3, 5, 6])
      expect(days({ ...user([]), restDays: [] })).toEqual([])
    })

    it('leaves it out when done today, or done that many times this week', () => {
      expect(due(weekly(3, [bw(TODAY, 'bw-day-2')]))).toHaveLength(0)
      expect(due(weekly(2, [bw('2026-11-23'), bw('2026-11-24')]), '2026-11-26')).toHaveLength(0)
      expect(due(weekly(3, [bw('2026-11-23'), bw('2026-11-24')]))).toHaveLength(1)
    })

    it('goes on from the day done last across weeks, and from the last day to the first', () => {
      expect(due(weekly(3, [bw('2026-11-19', 'bw-day-1')]))[0].title).toBe('Body weight, Day 2')
      expect(due(weekly(3, [bw('2026-11-17', 'bw-day-3'), bw('2026-11-18', 'bw-day-1')]))[0].title).toBe('Body weight, Day 2')
      expect(due(weekly(3, [bw('2026-11-20', 'bw-day-2'), bw('2026-11-20', 'bw-day-4')]))[0].title).toBe('Body weight, Day 5')
      expect(due(weekly(3, [bw('2026-11-20', 'bw-day-5')]))[0].title).toBe('Body weight, Day 1')
    })
  })

  describe('stretching due today', () => {
    const st = (date: string, plan: string) => ({ id: `${date}-${plan}`, kind: 'stretch' as const, plan, date, seconds: 45, exercises: [] })
    const due = (u: User, today = TODAY) => exerciseFeed(u, ref, today).events.filter((e) => e.id.startsWith('due/stretch/'))
    const chosen = (routines: string[], sessions: User['sessions'] = [], restDays?: number[]): User => ({ ...user([], sessions), stretchRoutines: routines, restDays })
    const week = (u: User) =>
      [0, 1, 2, 3, 4, 5, 6].map((d) => due(u, addDays('2026-11-23', d))[0]?.title ?? '-')

    it('plans each routine chosen once a week, spread over the week, rest days included', () => {
      const all = ['warm-up', 'full-body', 'hips-back']
      expect(week(chosen(all))).toEqual(['Warm-up', '-', 'Full body', '-', 'Hips and back', '-', '-'])
      expect(week(chosen(all, [], [0, 2, 4]))).toEqual(['Warm-up', '-', 'Full body', '-', 'Hips and back', '-', '-'])
      expect(week(chosen(['hips-back', 'warm-up']))).toEqual(['Warm-up', '-', '-', 'Hips and back', '-', '-', '-'])
      expect(week(chosen(['full-body']))).toEqual(['Full body', '-', '-', '-', '-', '-', '-'])
      expect(week(chosen([]))).toEqual(['-', '-', '-', '-', '-', '-', '-'])
      expect(week(user([]))).toEqual(['-', '-', '-', '-', '-', '-', '-'])
      expect(due(chosen(all))).toEqual([
        expect.objectContaining({ title: 'Full body', start: TODAY, end: '2026-11-26', allDay: true, status: 'planned', kind: 'stretch' }),
      ])
    })

    it('gives a static routine the hold done last', () => {
      expect(due(chosen(['warm-up', 'full-body', 'hips-back'], [st('2026-11-01', 'full-body')]))[0].description).toMatch(/^Hold 45 s: /)
    })

    it('leaves out a routine already done this week, but not one done last week', () => {
      const all = ['warm-up', 'full-body', 'hips-back']
      expect(due(chosen(all, [st('2026-11-23', 'full-body')]))).toHaveLength(0)
      expect(due(chosen(all, [st(TODAY, 'full-body')]))).toHaveLength(0)
      expect(due(chosen(all, [st('2026-11-22', 'full-body')]))).toHaveLength(1)
      expect(due(chosen(all, [st(TODAY, 'warm-up')]))).toHaveLength(1)
    })
  })
})

describe('body weight day order', () => {
  const bw = (date: string, plan: string) => ({ id: `${date}-${plan}`, kind: 'bodyweight' as const, plan, date, seconds: 40, exercises: [] })
  const order = (sessions: User['sessions']) =>
    bwDayOrder(user([], sessions), TODAY).map(({ day, done }) => `${day.name}${done ? ' done' : ''}`)

  it('starts at Day 1 with nothing done', () => {
    expect(order([])).toEqual(['Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5'])
  })

  it('puts a day done last week below, as the next round goes on from it', () => {
    expect(order([bw('2026-11-19', 'bw-day-1')])).toEqual(['Day 2', 'Day 3', 'Day 4', 'Day 5', 'Day 1 done'])
    expect(order([bw('2026-11-12', 'bw-day-1'), bw('2026-11-19', 'bw-day-2'), bw('2026-11-24', 'bw-day-3')])).toEqual([
      'Day 4',
      'Day 5',
      'Day 1 done',
      'Day 2 done',
      'Day 3 done',
    ])
  })

  it('starts a new round after the last day, keeping days done this week below', () => {
    expect(order([bw('2026-11-19', 'bw-day-5')])).toEqual(['Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5'])
    expect(order([bw('2026-11-24', 'bw-day-5')])).toEqual(['Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5 done'])
  })
})
