// Fork: the owner's program was started while programs still ran as a rotation (days in order,
// no dates), and kept running that way after Plan became the circle of the week. Plan drew the
// week with its dates while Home put the next day on every day, rest days too ("Это по твоему
// БЕЗ ДАТ?"). An app-managed rotation of the active program moves onto its dates once.
import { describe, expect, it } from 'vitest'
import { programOnDates, cycleOf, weekOf } from './cycle.js'
import { effectiveRoutineIds } from './history.js'
import { scheduleModeOf } from './rotation.js'

const TODAY = '2026-12-20' // Sunday
const S = (over = {}) => ({
  routines: [{ id: 'r1', name: 'Day 1', ex: [{ id: 'x', sets: 3 }] }, { id: 'r2', name: 'Day 2', ex: [{ id: 'y', sets: 3 }] }, { id: 'r3', name: 'Day 3', ex: [{ id: 'z', sets: 3 }] }],
  programs: [{ id: 'p1', name: 'PPL', days: ['r1', 'r2', 'r3'] }],
  activeProgramId: 'p1', week: { 1: ['r1'], 3: ['r2'], 5: ['r3'] }, dayPlan: {}, workouts: [],
  rotation: { id: 'rot', sequence: ['r1', 'r2', 'r3'], label: 'PPL' },
  queue: { ids: ['r1', 'r2', 'r3'], since: 1, startsOn: '2026-12-01', label: 'PPL', rotationId: 'rot' },
  scheduleMode: null,
  ...over,
})

describe('the program onto its dates', () => {
  it('a rotation the app runs for the active program becomes the week on dates', () => {
    const s = S()
    expect(scheduleModeOf(s)).toBe('rotation')
    expect(effectiveRoutineIds(s, TODAY, TODAY)).toEqual(['r1'])   // the next day, on a Sunday
    expect(programOnDates(s, TODAY)).toBe(true)
    expect(scheduleModeOf(s)).toBe('cycle')
    expect(s.queue).toBeNull()
    expect(effectiveRoutineIds(s, TODAY, TODAY)).toEqual([])        // Sunday is a day off
    expect(effectiveRoutineIds(s, '2026-12-21', TODAY)).toEqual(['r1'])
  })

  it('a coach week (a queue the app did not write) is left to its coach', () => {
    const s = S({ queue: { ids: ['r1', 'r2'], since: 1, startsOn: '2026-12-01', label: 'Coach' } })
    expect(programOnDates(s, TODAY)).toBe(false)
    expect(scheduleModeOf(s)).toBe('rotation')
  })

  it('already on dates, or no program running: nothing to do', () => {
    const s = S({ queue: null, rotation: null, scheduleMode: 'cycle' })
    expect(programOnDates(s, TODAY)).toBe(false)
    expect(programOnDates(S({ activeProgramId: null, programs: [] }), TODAY)).toBe(false)
  })

  it('a week shown and not running is its plan: nothing in it is missed', () => {
    const s = S()
    const c = cycleOf(s, 'p1', TODAY)
    const states = weekOf(s, c, TODAY, TODAY, false).flatMap(d => d.items.map(x => x.state))
    expect(states.length).toBe(3)
    expect(states.every(x => x === 'plan')).toBe(true)
  })

  it('a rotation chosen without a pass yet (Settings) moves too', () => {
    const s = S({ queue: null, scheduleMode: 'rotation' })
    expect(programOnDates(s, TODAY)).toBe(true)
    expect(scheduleModeOf(s)).toBe('cycle')
  })
})
