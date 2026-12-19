// @vitest-environment happy-dom
// Plan as the dial of the program's round (fork redesign): every program a chip, the shown one's
// round of days on the dial, its length, the even / in a row / earlier / later layouts, starting
// it on dates, the next two weeks and the day cards. The circle itself is lib/cycle.test.js.
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { useStore } from '../store/useStore.js'
import { todayISO } from '../lib/format.js'
import PlanDial from './PlanDial.jsx'

const nav = vi.fn()
vi.mock('react-router-dom', () => ({ useNavigate: () => nav }))
vi.mock('../sheets.jsx', () => ({
  dayOverrideSheet: vi.fn(), menuSheet: vi.fn(), confirmSheet: vi.fn(o => o.onConfirm()), starterPlanSheet: vi.fn(),
  exportPlanFile: vi.fn(), printWholePlan: vi.fn(), importPlanFile: vi.fn(), planHasRoutines: () => true,
}))

const routines = [
  { id: 'up', name: 'Upper', emoji: 'barbell', ex: [{ id: '0025', sets: 4, reps: 8, repsMin: 6 }, { id: '0025', sets: 3, reps: 10 }] },
  { id: 'lg', name: 'Legs', emoji: 'legs', ex: [{ id: '0025', sets: 3, reps: 12 }] },
  { id: 'fl', name: 'Full', emoji: 'dumbbell', ex: [] },
  { id: 'kb', name: 'Bells', emoji: 'kettlebell', ex: [] },
]
const programs = [
  { id: 'p1', name: 'Three days', emoji: 'barbell', days: ['up', 'lg', 'fl'] },
  { id: 'p2', name: 'Home', emoji: 'kettlebell', days: ['kb'] },
]

let host, root
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  nav.mockClear()
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); host.remove() })

const setS = (over = {}) => useStore.setState(s => ({
  S: { ...s.S, routines, programs, activeProgramId: 'p1', scheduleMode: 'cycle', cycles: {}, week: {}, dayPlan: {}, workouts: [], queue: null, rotation: null, ...over },
}))
const mount = () => act(() => root.render(<PlanDial />))
const S = () => useStore.getState().S
const button = text => [...host.querySelectorAll('button')].find(b => b.textContent.trim() === text)

describe('Plan — the dial', () => {
  it('shows every program as a chip and the running one on the dial', () => {
    setS()
    mount()
    expect([...host.querySelectorAll('.pl-chip')].map(c => c.textContent)).toEqual(['Three days', 'Home', ''])
    expect(host.querySelector('.pl-dh b').textContent).toBe('Three days')
    expect(host.querySelectorAll('.pl-slot')).toHaveLength(7)
    expect(host.querySelectorAll('.pl-bead')).toHaveLength(3)
    expect(host.querySelector('.pl-lenhint').textContent).toBe('3 workouts · 4 days of rest')
    // a week, no length of its own to set (owner, 19.12.2026)
    expect(host.querySelector('[aria-label="One day longer"]')).toBe(null)
  })

  it('a day moves a day on with the arrow keys, and the round is saved', () => {
    setS()
    mount()
    act(() => host.querySelectorAll('.pl-bead')[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })))
    expect(S().cycles.p1.days.find(d => d.id === 'lg').at).toBe(3)
  })

  it('the next week and the one before are a tap away, the same weekdays on them; the name brings back this one', () => {
    setS({ cycles: { p1: { length: 7, start: '2024-01-01', days: [{ id: 'up', at: 1 }, { id: 'lg', at: 3 }, { id: 'fl', at: 5 }] } } })
    mount()
    const days = () => [...host.querySelectorAll('.pl-slot b')].map(b => +b.textContent)
    const beads = () => [...host.querySelectorAll('.pl-bead small')].map(b => +b.textContent)
    const now = days(), on = beads()
    act(() => host.querySelector('[aria-label="Next week"]').click())
    expect(host.querySelector('.pl-rounds .nm b').textContent).toBe('Next week')
    expect(days()).not.toEqual(now)
    // every workout a week later: the same weekday (a date past the end of a month wraps round)
    expect(beads().map((d, i) => (d - on[i] + 31) % 31 === 7 || (d - on[i] + 30) % 30 === 7)).toEqual([true, true, true])
    expect(host.querySelector('.pl-hand')).toBe(null)          // today is not in that week
    act(() => host.querySelector('.pl-rounds .nm').click())
    expect(host.querySelector('.pl-rounds .nm b').textContent).toBe('This week')
    expect(days()).toEqual(now)
  })

  it('the dial shows the week as it went: a workout on a day off, and the rest in the order left', () => {
    // Tue up, Thu lg, Sat fl; the week of today: fl done on its Monday
    const monday = (() => { const d = new Date(todayISO() + 'T12:00:00'); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d })()
    const iso = n => { const d = new Date(monday); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }
    setS({ cycles: { p1: { length: 7, start: '2024-01-01', days: [{ id: 'up', at: 1 }, { id: 'lg', at: 3 }, { id: 'fl', at: 5 }] } },
      workouts: [{ id: 'w1', d: iso(0), start: new Date(iso(0) + 'T18:00:00').getTime(), routineIds: ['fl'], entries: [] }] })
    mount()
    const beads = [...host.querySelectorAll('.pl-bead')]
    expect(beads.filter(b => b.classList.contains('done')).map(b => +b.querySelector('small').textContent)).toEqual([+iso(0).slice(8)])
    // what is left goes on the open days in the program's order: Tuesday up, Thursday lg, Saturday free
    expect(beads.filter(b => !b.classList.contains('done')).map(b => b.getAttribute('aria-label').split(',')[0])).toEqual(['Upper', 'Legs'])
  })

  it('a circle saved with a length of its own is written back as its week', () => {
    setS({ cycles: { p1: { length: 9, start: '2026-01-07', days: [{ id: 'up', at: 0 }, { id: 'lg', at: 2 }, { id: 'fl', at: 4 }] } } })
    mount()
    expect(S().cycles.p1.length).toBe(7)
    expect(S().cycles.p1.start).toBe('2024-01-01')
    expect(host.querySelectorAll('.pl-slot')).toHaveLength(7)
  })

  it('evenly, in a row, earlier and later lay the round out', () => {
    setS()
    mount()
    act(() => button('In a row').click())
    expect(S().cycles.p1.days.map(d => d.at)).toEqual([0, 1, 2])
    act(() => button('Later').click())
    expect(S().cycles.p1.days.map(d => d.at)).toEqual([1, 2, 3])
    act(() => button('Evenly').click())
    expect(S().cycles.p1.days.map(d => d.at)).toEqual([1, 3, 5])
  })

  it('another program is shown from its chip and started on its dates', () => {
    setS()
    mount()
    act(() => host.querySelectorAll('.pl-chip')[1].click())
    expect(host.querySelector('.pl-dh b').textContent).toBe('Home')
    act(() => button('Start').click())
    expect(S().activeProgramId).toBe('p2')
    expect(S().scheduleMode).toBe('cycle')
  })

  it('a program running in order offers to put it on dates', () => {
    setS({ scheduleMode: 'rotation', rotation: { id: 'r', sequence: ['up', 'lg', 'fl'] }, queue: { ids: ['up', 'lg', 'fl'], since: 0, startsOn: todayISO(), rotationId: 'r' } })
    mount()
    expect(host.querySelector('.pl-foot .note').textContent).toBe('Days run in order now, without dates.')
    act(() => button('Put on dates').click())
    expect(S().scheduleMode).toBe('cycle')
    expect(S().queue).toBe(null)
  })
})

describe('Plan — under the dial', () => {
  it('the next two weeks: fourteen dates, the running plan on them', () => {
    setS()
    mount()
    expect(host.querySelectorAll('.pl-dt')).toHaveLength(14)
    expect(host.querySelectorAll('.pl-dt .g:not(.rest)').length).toBeGreaterThanOrEqual(5)
  })

  it('a day card lists its exercises with sets and reps, and its buttons open the day', () => {
    setS()
    mount()
    const card = host.querySelector('.pl-card')
    expect(card.querySelector('.ttl').textContent).toBe('Upper')
    expect([...card.querySelectorAll('.ex .sr')].map(e => e.textContent)).toEqual(['4 × 6–8', '3 × 10'])
    act(() => button('Edit').click())
    expect(nav).toHaveBeenCalledWith('/plan/r/up')
    act(() => button('Exercise').click())
    expect(nav).toHaveBeenCalledWith('/plan/r/up', { state: { addExercise: true } })
  })

  it('no programs at all offers to make one or load the starter plan', () => {
    setS({ routines: [], programs: [], activeProgramId: null, scheduleMode: null })
    mount()
    expect(host.textContent).toContain('No programs yet.')
  })
})
