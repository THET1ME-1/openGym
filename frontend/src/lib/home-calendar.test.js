import { describe, expect, it } from 'vitest'
import { dayState, monthGrid, weekPips, weightChange, recentWorkouts, latestMeasurements, exerciseSummary } from './home-calendar.js'
import { DAY_PALETTE } from './day-colors.js'

const TODAY = '2026-12-17' // Thursday
const workout = (d, id, extra = {}) => ({ id: 'w' + d + id, d, start: new Date(d + 'T18:00:00').getTime(), end: new Date(d + 'T19:00:00').getTime(), routineIds: [id], routineId: id, name: id, entries: [], ...extra })
const S = (over = {}) => ({
  routines: [{ id: 'up', name: 'Upper', ex: [{ id: '1' }] }, { id: 'lg', name: 'Legs', ex: [{ id: '1' }] }, { id: 'fl', name: 'Full', ex: [{ id: '1' }] }],
  week: { 1: ['up'], 3: ['lg'], 5: ['fl'] },
  dayPlan: {}, dayNotes: {}, workouts: [], bodyweight: [], measurements: [], queue: null, rotation: null, programs: [], activeProgramId: null,
  ...over,
})

describe('dayState', () => {
  it('a day with a logged workout is done, with the routine the workout trained', () => {
    const st = dayState(S({ workouts: [workout('2026-12-14', 'up')] }), '2026-12-14', TODAY)
    expect(st.kind).toBe('done')
    expect(st.routineIds).toEqual(['up'])
    expect(st.workouts).toHaveLength(1)
  })

  it('today with a plan is today and names the planned routine', () => {
    const st = dayState(S({ week: { 4: ['lg'] } }), TODAY, TODAY)
    expect(st.kind).toBe('today')
    expect(st.routineIds).toEqual(['lg'])
  })

  it('a past planned day with nothing logged is missed', () => {
    expect(dayState(S(), '2026-12-16', TODAY).kind).toBe('missed')
  })

  it('on a circle of dates the plan comes from the circle: a day it fills, a day taken off it is moved', () => {
    const circle = S({ scheduleMode: 'cycle', activeProgramId: 'p', programs: [{ id: 'p', days: ['up', 'lg'] }],
      cycles: { p: { length: 3, start: '2026-12-15', days: [{ id: 'up', at: 0 }, { id: 'lg', at: 1 }] } } })
    expect(dayState(circle, '2026-12-19', TODAY)).toMatchObject({ kind: 'plan', routineIds: ['lg'] })   // Saturday, no weekday plan
    expect(dayState(circle, '2026-12-20', TODAY).kind).toBe('free')                                       // the round's day off
    expect(dayState({ ...circle, dayPlan: { '2026-12-21': 'rest' } }, '2026-12-21', TODAY).kind).toBe('moved')
  })

  it('a past planned day with a note on it is noted, not missed', () => {
    const st = dayState(S({ dayNotes: { '2026-12-16': { text: 'sick' } } }), '2026-12-16', TODAY)
    expect(st.kind).toBe('noted')
    expect(st.note).toBeTruthy()
  })

  it('a planned weekday turned into a rest day is moved', () => {
    expect(dayState(S({ dayPlan: { '2026-12-16': 'rest' } }), '2026-12-16', TODAY).kind).toBe('moved')
  })

  it('a session moved onto a day off counts as planned there and says it was rescheduled', () => {
    const st = dayState(S({ dayPlan: { '2026-12-19': 'fl' } }), '2026-12-19', TODAY)
    expect(st.kind).toBe('plan')
    expect(st.routineIds).toEqual(['fl'])
    expect(st.ovr).toBe(true)
  })

  it('future plan, future day off and past day off', () => {
    expect(dayState(S(), '2026-12-18', TODAY).kind).toBe('plan')
    expect(dayState(S(), '2026-12-20', TODAY).kind).toBe('free')
    expect(dayState(S(), '2026-12-15', TODAY).kind).toBe('rest')
  })

  it('a check-in with values marks the day with the ruler, a weigh-in alone with the scale', () => {
    const s = S({ measurements: [{ d: '2026-12-15', waist: 82 }], bodyweight: [{ d: '2026-12-15', w: 78 }, { d: '2026-12-14', w: 78.4 }] })
    expect(dayState(s, '2026-12-15', TODAY).meas).toBe('ruler')
    expect(dayState(s, '2026-12-14', TODAY).meas).toBe('scale')
    expect(dayState(s, '2026-12-13', TODAY).meas).toBe(null)
  })
})

describe('monthGrid', () => {
  it('December 2026 from Monday: five rows, the 1st in the Tuesday column', () => {
    const g = monthGrid(S(), 2026, 11, TODAY)
    expect(g.rows).toBe(5)
    expect(g.cells).toHaveLength(35)
    expect(g.cells[0]).toBe(null)
    expect(g.cells[1].iso).toBe('2026-12-01')
    expect(g.cells[31].iso).toBe('2026-12-31')
    expect(g.cells[32]).toBe(null)
  })

  it('November 2026 from Monday needs six rows', () => {
    expect(monthGrid(S(), 2026, 10, TODAY).rows).toBe(6)
  })

  it('a Sunday start moves the 1st one column right', () => {
    const g = monthGrid(S({ weekStart: 0 }), 2026, 11, TODAY)
    expect(g.cells[2].iso).toBe('2026-12-01')
    expect(g.order[0]).toBe(0)
  })
})

describe('weekPips', () => {
  it('one pip per planned session this week: the done ones filled in the colour of what was trained', () => {
    const s = S({ workouts: [workout('2026-12-14', 'up'), workout('2026-12-16', 'lg')] })
    const pips = weekPips(s, TODAY)
    expect(pips.done).toBe(2)
    expect(pips.planned).toBe(3)
    expect(pips.items.map(p => p.done)).toEqual([true, true, false])
    expect(pips.items[0].color).toBe(DAY_PALETTE[0])
    expect(pips.items[2].color).toBe(DAY_PALETTE[2])
  })

  it('training beyond the plan adds filled pips, never a negative open count', () => {
    const s = S({ week: { 1: ['up'] }, workouts: [workout('2026-12-14', 'up'), workout('2026-12-15', 'lg')] })
    const pips = weekPips(s, TODAY)
    expect(pips.items.filter(p => !p.done)).toHaveLength(0)
    expect(pips.items).toHaveLength(2)
  })
})

describe('weightChange', () => {
  it('compares the latest weigh-in with the last one a week or more before it', () => {
    const s = S({ bodyweight: [{ d: '2026-12-07', w: 78.8 }, { d: '2026-12-14', w: 78.4 }, { d: '2026-12-16', w: 78.3 }] })
    const ch = weightChange(s)
    expect(ch.w).toBe(78.3)
    expect(ch.d).toBe('2026-12-16')
    expect(ch.delta).toBeCloseTo(-0.5)
  })

  it('no week-old reading: no change to report', () => {
    expect(weightChange(S({ bodyweight: [{ d: '2026-12-14', w: 78.4 }] })).delta).toBe(null)
    expect(weightChange(S())).toBe(null)
  })
})

describe('recentWorkouts', () => {
  it('newest first, with volume and duration', () => {
    const s = S({ workouts: [workout('2026-12-09', 'lg'), workout('2026-12-16', 'lg'), workout('2026-12-14', 'up')] })
    const list = recentWorkouts(s, 2)
    expect(list.map(x => x.iso)).toEqual(['2026-12-16', '2026-12-14'])
    expect(list[0].ms).toBe(3600000)
    expect(list[0].routineId).toBe('lg')
  })
})

describe('latestMeasurements', () => {
  it('the last check-in, each enabled field with its change since the one before', () => {
    const s = S({ measurements: [{ d: '2026-12-01', waist: 83, chest: 100.5 }, { d: '2026-12-15', waist: 82, chest: 101 }] })
    const m = latestMeasurements(s)
    expect(m.d).toBe('2026-12-15')
    expect(m.rows.find(r => r.key === 'waist')).toMatchObject({ value: 82, delta: -1 })
    expect(m.rows.find(r => r.key === 'chest').delta).toBeCloseTo(0.5)
  })

  it('nothing logged: null', () => {
    expect(latestMeasurements(S())).toBe(null)
  })
})

describe('exerciseSummary', () => {
  it('the first names as the catalogue writes them, without the English in brackets, capital first, and how many are left', () => {
    const s = exerciseSummary(['жим ногами 45° (Sled 45° Leg Press)', 'сгибание ног сидя (Lever Seated Leg Curl)', 'жим над головой', 'махи', 'тяга'])
    expect(s.head).toBe('Жим ногами 45°, сгибание ног сидя, жим над головой')
    expect(s.more).toBe(2)
  })

  it('drops English that holds brackets of its own, and keeps the translation’s own brackets', () => {
    expect(exerciseSummary(['разгибание трицепса на блоке (с канатом) (cable pushdown (with rope attachment))']).head)
      .toBe('Разгибание трицепса на блоке (с канатом)')
  })

  it('keeps a name that is all in brackets and a short list whole', () => {
    expect(exerciseSummary(['(Burpee)', 'Plank'])).toEqual({ head: '(Burpee), Plank', more: 0 })
  })
})
