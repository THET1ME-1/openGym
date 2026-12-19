import { describe, expect, it } from 'vitest'
import { cycleOf, cycleIdsOn, slotOf, slotDate, moveCycleDay, arrangeCycle, activateCycle, settleCycle, weekOf } from './cycle.js'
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

  it('a program with rest days in its order lays them out day after day from the first day of the week', () => {
    const c = cycleOf(S({ programs: [{ id: 'p', name: 'P', days: ['up', 'rest', 'lg', 'fl', 'rest'] }] }), 'p', TODAY)
    expect(c.length).toBe(7)
    expect(c.days.map(d => d.at)).toEqual([0, 2, 3])
  })

  it('keeps a saved week and follows the program: a removed day leaves, a new one takes a free day', () => {
    const s = S({ cycles: { p: { length: 7, start: '2024-01-01', days: [{ id: 'up', at: 0 }, { id: 'old', at: 3 }, { id: 'lg', at: 5 }] } } })
    expect(cycleOf(s, 'p', TODAY).days.map(d => [d.id, d.at])).toEqual([['up', 0], ['lg', 5], ['fl', 1]])
  })

  it('a circle saved with a length of its own is read as a week: each workout on the weekday of its date', () => {
    // 9 days from Wednesday 16 December: Thu 17, Sat 19, Wed 23 (phone, 19.12.2026)
    const s = S({ cycles: { p: { length: 9, start: '2026-12-16', days: [{ id: 'up', at: 1 }, { id: 'lg', at: 3 }, { id: 'fl', at: 7 }] } } })
    const c = cycleOf(s, 'p', TODAY)
    expect(c).toMatchObject({ length: 7, start: '2024-01-01' })
    // Thursday, Saturday and Wednesday of the week
    expect(c.days.map(d => [d.id, d.at])).toEqual([['up', 3], ['lg', 5], ['fl', 2]])
  })

  it('a week that started mid-week keeps its weekdays and starts on the first day of the week', () => {
    const s = S({ cycles: { p: { length: 7, start: '2026-12-16', days: [{ id: 'up', at: 0 }, { id: 'lg', at: 2 }] } } })
    // Wednesday, Friday; the program's third day, never placed, takes the first free one
    expect(cycleOf(s, 'p', TODAY).days.map(d => d.at)).toEqual([2, 4, 0])
  })

  it('a week that starts on Sunday counts its days from Sunday', () => {
    const c = cycleOf(S({ weekStart: 0, week: { 2: ['up'], 4: ['lg'], 6: ['fl'] } }), 'p', TODAY)
    expect(c.start).toBe('2023-12-31')
    expect(c.days.map(d => d.at)).toEqual([2, 4, 6])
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

  it('with every day of the week taken, a day added shares a day', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g']
    const s = S({ scheduleMode: 'cycle', routines: [...ids, 'h'].map(id => ({ id, name: id, ex: [] })),
      programs: [{ id: 'p', name: 'P', days: [...ids, 'h'] }], cycles: { p: { length: 7, start: '2024-01-01', days: ids.map((id, at) => ({ id, at })) } } })
    const c = cycleOf(s, 'p', TODAY)
    expect(c.length).toBe(7)
    expect(c.days.find(d => d.id === 'h').at).toBe(0)
    expect(cycleIdsOn(s, '2026-12-14')).toEqual(['a', 'h'])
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
  })

  it('is the schedule mode, unless a coach queue arrived', () => {
    expect(scheduleModeOf(running())).toBe('cycle')
    expect(scheduleModeOf(running({ queue: { ids: ['up'], since: 0, startsOn: TODAY } }))).toBe('rotation')
  })
})

describe('the week as it went', () => {
  // Tue up, Thu lg, Sat fl, every week from Monday 14 December
  const week = (workouts = []) => S({ scheduleMode: 'cycle', workouts,
    cycles: { p: { length: 7, start: '2024-01-01', days: [{ id: 'up', at: 1 }, { id: 'lg', at: 3 }, { id: 'fl', at: 5 }] } } })
  const did = (d, id) => ({ id: 'w' + d + id, d, start: new Date(d + 'T18:00:00').getTime(), routineIds: id ? [id] : [], entries: [] })
  const on = (s, iso, today) => cycleIdsOn(s, iso, today)

  it('a workout on a day off shows on that date, once; the week goes on as planned', () => {
    const s = week([did('2026-12-15', 'up'), did('2026-12-17', 'lg'), did('2026-12-19', 'fl'), did('2026-12-20', 'up')])
    const w = weekOf(s, cycleOf(s, 'p'), '2026-12-20', '2026-12-20')
    expect(w[6].items).toEqual([{ id: 'up', entry: null, state: 'done' }])
    expect(on(s, '2026-12-22', '2026-12-20')).toEqual(['up'])   // the next week: the plan again
  })

  it('another order once: the rest of the week takes what is left, in its order', () => {
    // Day 3 first, on Tuesday: Thursday is day 1, Saturday day 2
    const s = week([did('2026-12-15', 'fl')])
    expect(on(s, '2026-12-17', '2026-12-15')).toEqual(['up'])
    expect(on(s, '2026-12-19', '2026-12-15')).toEqual(['lg'])
    expect(on(s, '2026-12-24', '2026-12-15')).toEqual(['lg'])   // the next Thursday: the plan again
  })

  it('a workout done early, on a day off, leaves the last day of the week free', () => {
    const s = week([did('2026-12-14', 'up')])
    expect(on(s, '2026-12-15', '2026-12-14')).toEqual(['lg'])
    expect(on(s, '2026-12-17', '2026-12-14')).toEqual(['fl'])
    expect(on(s, '2026-12-19', '2026-12-14')).toEqual([])
  })

  it('a day missed stays marked missed on its date; the rest of the week keeps its plan', () => {
    const s = week()
    const w = weekOf(s, cycleOf(s, 'p'), '2026-12-18', '2026-12-18')
    expect(w[1].items).toEqual([{ id: 'up', entry: 0, state: 'missed' }])
    expect(w[3].items).toEqual([{ id: 'lg', entry: 1, state: 'missed' }])
    expect(w[5].items).toEqual([{ id: 'fl', entry: 2, state: 'plan' }])
  })

  it('another order and then a day missed: the missed day shows what the new order gave it', () => {
    const s = week([did('2026-12-15', 'fl')])
    const w = weekOf(s, cycleOf(s, 'p'), '2026-12-18', '2026-12-18')
    expect(w[3].items).toEqual([{ id: 'up', entry: 1, state: 'missed' }])
    expect(w[5].items).toEqual([{ id: 'lg', entry: 2, state: 'plan' }])
  })

  it('a workout without a day of the plan still fills its date', () => {
    const s = week([did('2026-12-15', null)])
    const w = weekOf(s, cycleOf(s, 'p'), '2026-12-15', '2026-12-15')
    expect(w[1].items).toEqual([{ id: null, entry: null, state: 'done' }])
    expect(on(s, '2026-12-17', '2026-12-15')).toEqual(['up'])
  })

  it('a week not run (a program shown, not started) is the plan as it stands', () => {
    const s = week([did('2026-12-15', 'fl')])
    const w = weekOf(s, cycleOf(s, 'p'), '2026-12-15', '2026-12-15', false)
    expect(w[1].items).toEqual([{ id: 'up', entry: 0, state: 'plan' }])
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

  it('a circle saved another way is written back as its week, once', () => {
    const s = S({ cycles: { p: { length: 9, start: '2026-12-16', days: [{ id: 'up', at: 1 }, { id: 'lg', at: 3 }, { id: 'fl', at: 7 }] } } })
    expect(settleCycle(s, 'p', TODAY)).toBe(true)
    expect(s.cycles.p).toEqual({ length: 7, start: '2024-01-01', days: [{ id: 'up', at: 3 }, { id: 'lg', at: 5 }, { id: 'fl', at: 2 }] })
    expect(settleCycle(s, 'p', TODAY)).toBe(false)
  })

  it('the week of the next weeks repeats the same weekdays', () => {
    const s = S({ cycles: { p: { length: 7, start: '2024-01-01', days: [{ id: 'up', at: 1 }, { id: 'lg', at: 3 }, { id: 'fl', at: 5 }] } } })
    const c = cycleOf(s, 'p', TODAY)
    expect(c.days.map(d => slotDate(c, d.at, TODAY))).toEqual(['2026-12-15', '2026-12-17', '2026-12-19'])
    expect(c.days.map(d => slotDate(c, d.at, '2026-12-21'))).toEqual(['2026-12-22', '2026-12-24', '2026-12-26'])
  })

  it('starting a program on the circle stops a running loop and keeps the circle', () => {
    const s = S({ queue: { ids: ['up'], since: 0, startsOn: TODAY, rotationId: 'r' }, rotation: { id: 'r', sequence: ['up', 'lg', 'fl'] }, scheduleMode: 'rotation' })
    activateCycle(s, 'p', TODAY)
    expect(s.scheduleMode).toBe('cycle')
    expect(s.queue).toBe(null)
    expect(s.activeProgramId).toBe('p')
    expect(s.cycles.p.days).toHaveLength(3)
  })
})
