import { describe, expect, it } from 'vitest'
import { activateCycle, cycleOf, cycleIdsOn, mendRotation } from './cycle.js'
import { programsOf, looseDays } from './programs.js'

// Fork (owner, 20.12.2026): "I picked Upper, legs, full body, why are the days of the other
// program here?" The running program's days are read from the loop (S.rotation.sequence); a
// program started on dates has to bring its own days into it.
const TODAY = '2026-12-20'
const S = (over = {}) => ({
  routines: ['p1', 'p2', 'p3', 'u1', 'u2', 'u3'].map(id => ({ id, name: id, ex: [] })),
  programs: [{ id: 'ppl', name: 'Push, pull, legs', days: ['p1', 'p2', 'p3'] }, { id: 'ulf', name: 'Upper, legs, full', days: ['u1', 'u2', 'u3'] }],
  activeProgramId: 'ppl', scheduleMode: 'cycle', week: {}, dayPlan: {}, workouts: [], queue: null,
  rotation: { id: 'r', sequence: ['p1', 'p2', 'p3'], label: 'Push, pull, legs' },
  ...over,
})
const daysOf = (s, id) => programsOf(s).find(p => p.id === id).days

describe('a program started on dates', () => {
  it('runs on its own days, the program before keeps its own', () => {
    const s = S()
    activateCycle(s, 'ulf', TODAY)
    expect(daysOf(s, 'ulf')).toEqual(['u1', 'u2', 'u3'])
    expect(daysOf(s, 'ppl')).toEqual(['p1', 'p2', 'p3'])
    expect(looseDays(s)).toEqual([])
    expect(cycleOf(s, 'ulf', TODAY).days.map(d => d.id)).toEqual(['u1', 'u2', 'u3'])
    expect(cycleIdsOn(s, '2026-12-21', TODAY)).toEqual(['u1'])
  })

  it('an edit made to the running days in the loop goes back to the program when another starts', () => {
    const s = S({ rotation: { id: 'r', sequence: ['p2', 'p1', 'p3'], label: 'Push, pull, legs' } })
    activateCycle(s, 'ulf', TODAY)
    expect(s.programs.find(p => p.id === 'ppl').days).toEqual(['p2', 'p1', 'p3'])
  })
})

describe('mendRotation: a loop left from the program before (1.5.7 and earlier)', () => {
  // Upper, legs, full started from Plan: the loop still held Push, pull, legs, and its week was
  // written from those days
  const broken = () => S({ activeProgramId: 'ulf',
    cycles: { ulf: { length: 7, start: '2024-01-01', days: [{ id: 'p1', at: 0 }, { id: 'p2', at: 1 }, { id: 'p3', at: 2 }], from: '2026-12-20' } } })

  it('gives the running program its own days back, and a week of them', () => {
    const s = broken()
    expect(daysOf(s, 'ulf')).toEqual(['p1', 'p2', 'p3'])
    expect(mendRotation(s, TODAY)).toBe(true)
    expect(daysOf(s, 'ulf')).toEqual(['u1', 'u2', 'u3'])
    expect(daysOf(s, 'ppl')).toEqual(['p1', 'p2', 'p3'])
    expect(cycleOf(s, 'ulf', TODAY).days.map(d => d.id)).toEqual(['u1', 'u2', 'u3'])
    expect(s.cycles.ulf.from).toBe('2026-12-20')
    expect(mendRotation(s, TODAY)).toBe(false)
  })

  it('a loop that is the running program\'s own is left alone', () => {
    const s = S()
    expect(mendRotation(s, TODAY)).toBe(false)
    const t = S({ rotation: { id: 'r', sequence: ['p2', 'p1', 'p3'], label: 'Push, pull, legs' } })
    expect(mendRotation(t, TODAY)).toBe(false)
  })
})
