import { describe, expect, it } from 'vitest'
import { workoutType, periodKey, periodKeys, countsBy, overview, periodSummary, recordsIn, liftsGrowth, habits, bodyLoad, prevPeriod } from './stats-overview.js'

const BENCH = '0025', SQUAT = '0043', BIKE = '3893'
const set = (w, r) => ({ w, r, done: true })
const entry = (id, sets) => ({ id, sets })
// a workout on `d` from 18:00, `min` minutes long
const wk = (d, entries, min = 60) => ({ id: 'w' + d + Math.random(), d, start: new Date(d + 'T18:00:00').getTime(), end: new Date(d + 'T18:00:00').getTime() + min * 60000, entries })
const upper = d => wk(d, [entry(BENCH, [set(60, 8), set(60, 8), set(60, 8)])])
const legs = d => wk(d, [entry(SQUAT, [set(80, 5), set(80, 5), set(80, 5)])])
const S = (workouts, over = {}) => ({ unit: 'kg', weekStart: 1, workouts, bodyweight: [], ...over })

describe('workoutType', () => {
  it('reads what a workout trained from where its sets went', () => {
    expect(workoutType(upper('2026-10-05'))).toBe('upper')
    expect(workoutType(legs('2026-10-05'))).toBe('legs')
    expect(workoutType(wk('2026-10-05', [entry(BENCH, [set(60, 8), set(60, 8)]), entry(SQUAT, [set(80, 5), set(80, 5)])]))).toBe('full')
    expect(workoutType(wk('2026-10-05', [{ id: BIKE, sets: [{ min: 20, done: true }] }]))).toBe('cardio')
  })
})

describe('periods', () => {
  it('a week starts on the profile first day, a month and a year by the calendar', () => {
    expect(periodKey('w', '2026-10-28', 1)).toBe('2026-10-26')
    expect(periodKey('w', '2026-10-28', 0)).toBe('2026-10-25')
    expect(periodKey('m', '2026-10-28')).toBe('2026-10')
    expect(periodKey('y', '2026-10-28')).toBe('2026')
  })

  it('every period from the first workout to today, empty ones included', () => {
    expect(periodKeys('m', '2025-11-20', '2026-02-01')).toEqual(['2025-11', '2025-12', '2026-01', '2026-02'])
    expect(periodKeys('y', '2024-03-01', '2026-02-01')).toEqual(['2024', '2025', '2026'])
    expect(periodKeys('w', '2026-10-14', '2026-10-28', 1)).toEqual(['2026-10-12', '2026-10-19', '2026-10-26'])
    expect(prevPeriod({ k: 'm', key: '2026-01' })).toEqual({ k: 'm', key: '2025-12' })
    expect(prevPeriod({ k: 'w', key: '2026-10-26' })).toEqual({ k: 'w', key: '2026-10-19' })
  })

  it('counts the workouts of each period', () => {
    const c = countsBy([upper('2026-10-05'), legs('2026-10-07'), upper('2026-11-02')], 'm')
    expect(c).toEqual({ '2026-10': 2, '2026-11': 1 })
  })
})

describe('overview', () => {
  it('all time: workouts, hours, the best month and the next round number', () => {
    const list = [...Array(12)].map((_, i) => upper(`2026-0${1 + (i % 3)}-1${i % 9}`))
    const o = overview(S(list), '2026-03-20')
    expect(o.count).toBe(12)
    expect(o.minutes).toBe(12 * 60)
    expect(o.first).toBe(list.map(w => w.d).sort()[0])
    expect(o.bestMonth).toEqual({ key: '2026-01', n: 4 })
    expect(o.milestone).toEqual({ prev: 10, next: 25 })
    expect(overview(S([]), '2026-03-20')).toMatchObject({ count: 0, first: null, bestMonth: null, milestone: { prev: 0, next: 10 } })
  })

  it('weeks in a row: a week not trained yet does not break it, a missed one does', () => {
    // weeks of 5, 12 and 19 October trained, 26 October (today's) not yet; 21 and 28 September missed one between
    const list = ['2026-09-21', '2026-10-05', '2026-10-12', '2026-10-19'].map(upper)
    expect(overview(S(list), '2026-10-28').streak).toEqual({ cur: 3, best: 3 })
    expect(overview(S(list), '2026-11-04').streak.cur).toBe(0)
  })
})

describe('periodSummary', () => {
  it('a period against the one before it, with what was trained', () => {
    const list = [upper('2026-09-03'), upper('2026-10-05'), legs('2026-10-07'), upper('2026-10-09')]
    const p = periodSummary(S(list), { k: 'm', key: '2026-10' })
    expect(p).toMatchObject({ n: 3, minutes: 180, prevN: 1, byType: { upper: 2, legs: 1 } })
  })
})

describe('recordsIn', () => {
  it('a set that beats the exercise’s best estimate so far is a record; the first time is not', () => {
    const list = [upper('2026-09-03'), wk('2026-10-05', [entry(BENCH, [set(65, 8)])]), wk('2026-10-08', [entry(BENCH, [set(62, 8)])])]
    const r = recordsIn(S(list), { k: 'm', key: '2026-10' })
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ d: '2026-10-05', id: BENCH, w: 65, r: 8 })
    expect(r[0].gain).toBeGreaterThan(5)
    expect(recordsIn(S(list), { k: 'm', key: '2026-09' })).toEqual([])
    expect(recordsIn(S(list), null).map(x => x.d)).toEqual(['2026-10-05'])   // all time
  })
})

describe('liftsGrowth', () => {
  it('the most trained lifts: the middle of the first three sessions against the last three', () => {
    const w = [40, 42, 44, 50, 55, 60, 61, 62].map((kg, i) => wk(`2026-0${1 + i}-10`, [entry(BENCH, [set(kg, 1)])]))
    // a light raise is noise: 3 kg one arm, never a lift to grow
    const light = [...Array(8)].map((_, i) => wk(`2026-0${1 + i}-12`, [entry('0334', [set(3, 12)])]))
    const g = liftsGrowth(S([...w, ...light].sort((a, b) => a.d.localeCompare(b.d))))
    expect(g.map(x => x.id)).toEqual([BENCH])
    expect(g[0]).toMatchObject({ was: 42, now: 61, sessions: 8 })
    expect(g[0].change).toBe(45)
    expect(g[0].monthly).toHaveLength(8)
  })
})

describe('habits', () => {
  it('weekdays in the order of the week, the usual hour, the usual length', () => {
    const h = habits(S([upper('2026-10-05'), upper('2026-10-12'), legs('2026-10-14')]), '2026-10-18')
    expect(h.weekdays).toEqual([2, 0, 1, 0, 0, 0, 0])
    expect(h.hour).toBe(18)
    expect(h.minutes).toBe(60)
    expect(h.perWeek).toBeCloseTo(1.5, 1)
  })
})

describe('bodyLoad', () => {
  it('sets per muscle in the period only', () => {
    const load = bodyLoad(S([upper('2026-09-03'), legs('2026-10-07')]), { k: 'm', key: '2026-10' })
    expect(load.quadriceps).toBe(3)
    expect(load.chest).toBeUndefined()
  })
})
