import { describe, expect, it } from 'vitest'
import { activateCycle, cycleIdsOn, moveCycleDay, weekOf, cycleOf, datePrograms } from './cycle.js'
import { dayState } from './home-calendar.js'

// Fork (owner, 20.12.2026): a program counts from the day it was started. The days before it were
// never due, so Home's month does not mark them missed.
const TODAY = '2026-12-17' // Thursday; the week runs from Monday 14 December
const S = (over = {}) => ({
  routines: [{ id: 'up', name: 'Upper', ex: [] }, { id: 'lg', name: 'Legs', ex: [] }, { id: 'fl', name: 'Full', ex: [] }],
  programs: [{ id: 'p', name: 'P', days: ['up', 'lg', 'fl'] }, { id: 'q', name: 'Q', days: ['fl', 'up'] }],
  activeProgramId: 'p', week: {}, dayPlan: {}, workouts: [], queue: null, rotation: null, scheduleMode: null,
  ...over,
})

describe('a program counts from the week it was started', () => {
  it('starting a program writes the day it starts', () => {
    const s = S()
    activateCycle(s, 'p', TODAY)
    expect(s.cycles.p.from).toBe(TODAY)
  })

  it('the days before it have nothing planned and are not missed, its own days are', () => {
    const s = S()
    activateCycle(s, 'p', '2026-12-14')
    expect(cycleIdsOn(s, '2026-12-07', TODAY)).toEqual([])
    expect(dayState(s, '2026-12-07', TODAY).kind).toBe('rest')
    expect(dayState(s, '2026-12-14', TODAY).kind).toBe('missed')
  })

  it('started mid-week, the days of that week before it are not missed either', () => {
    const s = S()
    activateCycle(s, 'p', TODAY)
    expect(dayState(s, '2026-12-14', TODAY).kind).toBe('rest')
    expect(dayState(s, '2026-12-17', TODAY).kind).toBe('today')
  })

  it('a workout logged before the start still shows as done', () => {
    const s = S({ workouts: [{ id: 'w', d: '2026-12-09', routineIds: ['up'], entries: [] }] })
    activateCycle(s, 'p', TODAY)
    expect(dayState(s, '2026-12-09', TODAY).kind).toBe('done')
  })

  it('started on a Thursday, its first day comes on Friday (as api/queue.js reads it)', () => {
    const s = S()
    activateCycle(s, 'p', TODAY)
    expect(cycleIdsOn(s, '2026-12-18', TODAY)).toEqual(['up'])
    expect(cycleIdsOn(s, '2026-12-21', TODAY)).toEqual(['up'])
  })

  it('the weeks ahead keep the plan', () => {
    const s = S()
    activateCycle(s, 'p', TODAY)
    expect(dayState(s, '2026-12-21', TODAY).kind).toBe('plan')
  })

  it('moving a day of the running program keeps its start', () => {
    const s = S()
    activateCycle(s, 'p', TODAY)
    moveCycleDay(s, 'p', 0, 1, '2026-12-30')
    expect(s.cycles.p.from).toBe(TODAY)
    expect(cycleOf(s, 'p', TODAY).from).toBe(TODAY)
  })

  it('starting the running program again keeps its start, another program starts that day', () => {
    const s = S()
    activateCycle(s, 'p', '2026-12-01')
    activateCycle(s, 'p', TODAY)
    expect(s.cycles.p.from).toBe('2026-12-01')
    activateCycle(s, 'q', TODAY)
    expect(s.cycles.q.from).toBe(TODAY)
  })

  it('a week drawn for a week before the start is the plan, nothing in it missed', () => {
    const s = S()
    activateCycle(s, 'p', TODAY)
    const items = weekOf(s, cycleOf(s, 'p', TODAY), '2026-12-07', TODAY).flatMap(d => d.items)
    expect(items.some(x => x.state === 'missed')).toBe(false)
  })

  it('a program already running without a start gets this week once', () => {
    const s = S({ scheduleMode: 'cycle', cycles: { p: { length: 7, start: '2026-01-05', days: [{ id: 'up', at: 0 }] } } })
    expect(datePrograms(s, TODAY)).toBe(true)
    expect(s.cycles.p.from).toBe('2026-12-14')
    expect(datePrograms(s, TODAY)).toBe(false)
  })
})
