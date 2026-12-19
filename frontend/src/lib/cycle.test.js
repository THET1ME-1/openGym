import { describe, expect, it } from 'vitest'
import { cycleOf, cycleIdsOn, slotOf, slotDate, moveCycleDay, arrangeCycle, setCycleLength, activateCycle, restartCycle, MIN_LENGTH, MAX_LENGTH } from './cycle.js'
import { effectiveRoutineIds } from './history.js'
import { scheduleModeOf } from './rotation.js'
import { weekTally } from './queue.js'

const TODAY = '2026-12-19' // Saturday
const S = (over = {}) => ({
  routines: [{ id: 'up', name: 'Upper', ex: [] }, { id: 'lg', name: 'Legs', ex: [] }, { id: 'fl', name: 'Full', ex: [] }],
  programs: [{ id: 'p', name: 'P', emoji: 'barbell', days: ['up', 'lg', 'fl'] }],
  activeProgramId: 'p', week: {}, dayPlan: {}, workouts: [], queue: null, rotation: null, scheduleMode: null,
  ...over,
})

describe('cycleOf', () => {
  it('a program without a saved circle gets a week, its days spread from Monday', () => {
    const c = cycleOf(S(), 'p', TODAY)
    expect(c.length).toBe(7)
    expect(slotOf(c, '2026-12-14')).toBe(0)   // the round starts on a Monday
    expect(c.days.map(d => [d.id, d.at])).toEqual([['up', 0], ['lg', 2], ['fl', 4]])
  })

  it('takes the weekdays the days already have in the fixed week', () => {
    const c = cycleOf(S({ week: { 2: ['up'], 4: ['lg'], 6: ['fl'] } }), 'p', TODAY)
    expect(c.days.map(d => d.at)).toEqual([1, 3, 5])
  })

  it('a program with rest days in its order lays them out one day each', () => {
    const c = cycleOf(S({ programs: [{ id: 'p', name: 'P', days: ['up', 'rest', 'lg', 'fl', 'rest'] }] }), 'p', TODAY)
    expect(c.length).toBe(5)
    expect(c.days.map(d => d.at)).toEqual([0, 2, 3])
  })

  it('keeps a saved circle and follows the program: a removed day leaves, a new one takes a free day', () => {
    const s = S({ cycles: { p: { length: 8, start: '2026-12-15', days: [{ id: 'up', at: 0 }, { id: 'old', at: 3 }, { id: 'lg', at: 5 }] } } })
    const c = cycleOf(s, 'p', TODAY)
    expect(c.length).toBe(8)
    expect(c.days.map(d => [d.id, d.at])).toEqual([['up', 0], ['lg', 5], ['fl', 1]])
  })

  it('a broken saved circle falls back to the default', () => {
    expect(cycleOf(S({ cycles: { p: { length: 'x', days: 3 } } }), 'p', TODAY).length).toBe(7)
  })
})

describe('dates', () => {
  it('a date maps to its day of the circle, before and after the start', () => {
    const c = { length: 7, start: '2026-12-14', days: [] }
    expect(slotOf(c, '2026-12-19')).toBe(5)
    expect(slotOf(c, '2026-12-21')).toBe(0)
    expect(slotOf(c, '2026-12-13')).toBe(6)
  })

  it('a day of the circle is dated within the round that holds today', () => {
    const c = { length: 7, start: '2026-12-07', days: [] }
    expect(slotDate(c, 0, TODAY)).toBe('2026-12-14')
    expect(slotDate(c, 6, TODAY)).toBe('2026-12-20')
  })
})

describe('the circle as the plan', () => {
  const running = (over = {}) => S({ scheduleMode: 'cycle', cycles: { p: { length: 7, start: '2026-12-14', days: [{ id: 'up', at: 0 }, { id: 'lg', at: 2 }, { id: 'fl', at: 5 }] } }, ...over })

  it('a running program with nothing saved yet plans on its default circle, the same one the dial shows', () => {
    const s = S({ scheduleMode: 'cycle' })
    expect(cycleIdsOn(s, '2026-12-21')).toEqual(['up'])   // Monday
    expect(cycleIdsOn(s, '2026-12-23')).toEqual(['lg'])   // Wednesday
    expect(cycleIdsOn(s, '2026-12-25')).toEqual(['fl'])   // Friday
    expect(cycleOf(s, 'p', TODAY).days.map(d => d.at)).toEqual([0, 2, 4])
  })

  it('a day added to the program, made without a weekday, takes the first free day for the dial and for Home alike', () => {
    const s = S({ scheduleMode: 'cycle', cycles: { p: { length: 7, start: '2026-12-14', days: [{ id: 'up', at: 0 }, { id: 'lg', at: 1 }] } } })
    // 'fl' is in the program but was never put on the circle
    expect(cycleOf(s, 'p', TODAY).days).toEqual([{ id: 'up', at: 0 }, { id: 'lg', at: 1 }, { id: 'fl', at: 2 }])
    expect(cycleIdsOn(s, '2026-12-16')).toEqual(['fl'])
  })

  it('a full round grows by a day for a day added to the program', () => {
    const full = [0, 1, 2].map(at => ({ id: ['up', 'lg', 'xx'][at], at }))
    const s = S({ scheduleMode: 'cycle', routines: [...S().routines, { id: 'xx', name: 'X', ex: [] }],
      programs: [{ id: 'p', name: 'P', days: ['up', 'lg', 'xx', 'fl'] }], cycles: { p: { length: 3, start: '2026-12-14', days: full } } })
    expect(cycleOf(s, 'p', TODAY)).toMatchObject({ length: 4, days: [...full, { id: 'fl', at: 3 }] })
    expect(cycleIdsOn(s, '2026-12-17')).toEqual(['fl'])
  })

  it('names the days that fall on a date, weeks ahead too', () => {
    expect(cycleIdsOn(running(), '2026-12-19')).toEqual(['fl'])
    expect(cycleIdsOn(running(), '2026-12-23')).toEqual(['lg'])
    expect(cycleIdsOn(running(), '2026-12-22')).toEqual([])
  })

  it('effectiveRoutineIds reads it, and a per-date override still wins', () => {
    expect(effectiveRoutineIds(running(), '2026-12-28', TODAY)).toEqual(['up'])
    expect(effectiveRoutineIds(running({ dayPlan: { '2026-12-28': 'rest' } }), '2026-12-28', TODAY)).toEqual([])
    expect(effectiveRoutineIds(running({ dayPlan: { '2026-12-22': 'fl' } }), '2026-12-22', TODAY)).toEqual(['fl'])
  })

  it('the weekday plan does not ride along while the circle runs', () => {
    expect(effectiveRoutineIds(running({ week: { 2: ['up'] } }), '2026-12-22', TODAY)).toEqual([])
  })

  it('the week count plans the circle days that fall in this calendar week', () => {
    // week of Mon 14 – Sun 20: up on the 14th, lg on the 16th, fl on the 19th
    expect(weekTally(running(), TODAY).planned).toBe(3)
    // a 10-day round puts only some of its days in this week
    // (from Dec 8: up on the 8th and 18th, lg on the 12th and 22nd, fl on the 15th)
    const ten = running({ cycles: { p: { length: 10, start: '2026-12-08', days: [{ id: 'up', at: 0 }, { id: 'lg', at: 4 }, { id: 'fl', at: 7 }] } } })
    expect(weekTally(ten, TODAY).planned).toBe(2)
  })

  it('is the schedule mode, unless a coach queue arrived', () => {
    expect(scheduleModeOf(running())).toBe('cycle')
    expect(scheduleModeOf(running({ queue: { ids: ['up'], since: 0, startsOn: TODAY } }))).toBe('rotation')
  })
})

describe('changing the circle', () => {
  const draft = () => { const s = S(); s.cycles = { p: cycleOf(s, 'p', TODAY) }; return s }

  it('moving a day onto a free day moves it; onto a taken one swaps the two', () => {
    const s = draft()
    moveCycleDay(s, 'p', 1, 3, TODAY)
    expect(s.cycles.p.days.map(d => d.at)).toEqual([0, 3, 4])
    moveCycleDay(s, 'p', 0, 4, TODAY)
    expect(s.cycles.p.days.map(d => d.at)).toEqual([4, 3, 0])
  })

  it('evenly spreads them from the first, in a row puts them day after day, shifts move all', () => {
    const s = draft()
    moveCycleDay(s, 'p', 1, 1, TODAY)
    arrangeCycle(s, 'p', 'even', TODAY)
    expect(s.cycles.p.days.map(d => d.at)).toEqual([0, 2, 4])
    arrangeCycle(s, 'p', 'row', TODAY)
    expect(s.cycles.p.days.map(d => d.at)).toEqual([0, 1, 2])
    arrangeCycle(s, 'p', 'later', TODAY)
    expect(s.cycles.p.days.map(d => d.at)).toEqual([1, 2, 3])
    arrangeCycle(s, 'p', 'earlier', TODAY)
    arrangeCycle(s, 'p', 'earlier', TODAY)
    expect(s.cycles.p.days.map(d => d.at)).toEqual([6, 0, 1])
  })

  it('a new length keeps every date of this round: only the next round starts sooner or later', () => {
    // a week from Monday 14 December: Tue 15, Thu 17, Sat 19 (phone, 19.12.2026)
    const s = S({ cycles: { p: { length: 7, start: '2026-12-14', days: [{ id: 'up', at: 1 }, { id: 'lg', at: 3 }, { id: 'fl', at: 5 }] } } })
    const dates = () => s.cycles.p.days.map(d => slotDate(s.cycles.p, d.at, TODAY))
    expect(dates()).toEqual(['2026-12-15', '2026-12-17', '2026-12-19'])
    setCycleLength(s, 'p', 9, TODAY)
    expect(dates()).toEqual(['2026-12-15', '2026-12-17', '2026-12-19'])
    expect(slotDate(s.cycles.p, 0, '2026-12-23')).toBe('2026-12-23')   // the next round: from Wednesday 23
    setCycleLength(s, 'p', 7, TODAY)
    expect(dates()).toEqual(['2026-12-15', '2026-12-17', '2026-12-19'])
  })

  it('a shorter round moves a day that no longer fits onto the last free day of it', () => {
    const s = S({ cycles: { p: { length: 9, start: '2026-12-14', days: [{ id: 'up', at: 0 }, { id: 'lg', at: 4 }, { id: 'fl', at: 8 }] } } })
    setCycleLength(s, 'p', 6, '2026-12-15')
    expect(s.cycles.p.days.map(d => d.at)).toEqual([0, 4, 5])
  })

  it('a new length keeps the days apart, within 3 to 28 and never under the count', () => {
    const s = draft()
    setCycleLength(s, 'p', 14, TODAY)
    expect(s.cycles.p.length).toBe(14)
    expect(new Set(s.cycles.p.days.map(d => d.at)).size).toBe(3)
    setCycleLength(s, 'p', 2, TODAY)
    expect(s.cycles.p.length).toBe(MIN_LENGTH)
    setCycleLength(s, 'p', 99, TODAY)
    expect(s.cycles.p.length).toBe(MAX_LENGTH)
  })

  it('starting a program on the circle stops a running loop and keeps the circle', () => {
    const s = S({ queue: { ids: ['up'], since: 0, startsOn: TODAY, rotationId: 'r' }, rotation: { id: 'r', sequence: ['up', 'lg', 'fl'] }, scheduleMode: 'rotation' })
    activateCycle(s, 'p', TODAY)
    expect(s.scheduleMode).toBe('cycle')
    expect(s.queue).toBe(null)
    expect(s.activeProgramId).toBe('p')
    expect(s.cycles.p.days).toHaveLength(3)
  })

  it('starting the round over puts its first day on today', () => {
    const s = draft()
    restartCycle(s, 'p', TODAY)
    expect(slotOf(s.cycles.p, TODAY)).toBe(s.cycles.p.days[0].at)
  })
})
