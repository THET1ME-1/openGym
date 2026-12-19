// @vitest-environment happy-dom
// Home after the fork redesign: the card under the calendar answers for today through the same
// helpers the old today row did (effectiveRoutineIds with the coach week, pins and overrides), the
// header counts the week through weekTally, and the narrow button opens the other workouts. These
// carry over what Home.queue.test.jsx and Home.startdoor.test.jsx held for the old layout.
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { startFlow, menuSheet, dayOverrideSheet } from '../sheets.jsx'
import { todayISO, isoOf } from '../lib/format.js'
import Home from './Home.jsx'
import DayPickerSheet from '../components/DayPickerSheet.jsx'

const nav = vi.fn()
vi.mock('react-router-dom', () => ({ useNavigate: () => nav }))
vi.mock('../sheets.jsx', () => ({
  starterPlanSheet: vi.fn(), bwSheet: vi.fn(), goalSheet: vi.fn(), dayOverrideSheet: vi.fn(),
  startFlow: vi.fn(), weighInsSheet: vi.fn(), workoutDetailSheet: vi.fn(), menuSheet: vi.fn(), logPastWorkoutSheet: vi.fn(),
}))

const routines = [
  { id: 'd1', name: 'US W1 D1', emoji: null, ex: [{ id: '0025', sets: 3 }] },
  { id: 'd2', name: 'US W1 D2', emoji: null, ex: [{ id: '0025', sets: 3 }] },
  { id: 'd3', name: 'US W1 D3', emoji: null, ex: [{ id: '0025', sets: 3 }] },
  { id: 'own', name: 'Core', emoji: null, ex: [{ id: '0025', sets: 2 }] },
]
const SINCE = Date.now() - 3 * 86400000
const daysFromToday = n => { const d = new Date(todayISO() + 'T12:00:00'); d.setDate(d.getDate() + n); return isoOf(d) }
const queue = (over = {}) => ({ ids: ['d1', 'd2', 'd3'], since: SINCE, startsOn: daysFromToday(-2), label: 'US W1', ...over })
const logged = id => {
  const start = SINCE + 3600000
  return { id: 'w-' + id, d: isoOf(new Date(start)), start, end: start + 3600000, routineIds: [id], routineId: id, name: routines.find(r => r.id === id).name, entries: [] }
}
const wd = new Date(todayISO() + 'T12:00:00').getDay()

let host, root
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  startFlow.mockClear(); nav.mockClear()
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); host.remove() })

const setS = (over = {}) => useStore.setState(s => ({
  S: { ...s.S, routines, week: {}, dayPlan: {}, dayNotes: {}, workouts: [], bodyweight: [], measurements: [], active: null, queue: queue(), rotation: null, scheduleMode: null, programs: undefined, activeProgramId: undefined, weighIn: false, ...over },
  user: null,
}))
const mount = () => act(() => root.render(<Home />))
const title = () => host.querySelector('.hm-card .ttl')?.textContent
const kicker = () => host.querySelector('.hm-card .k')?.textContent
const goButton = () => host.querySelector('.hm-card .hm-go')
const note = () => host.querySelector('.hm-card .note')?.textContent
const week = () => host.querySelector('.hm-streak .t1')?.textContent

describe('Home — the day card answers for today', () => {
  it('names the queue session for today and starts it', () => {
    setS()
    mount()
    expect(title()).toBe('US W1 D1')
    expect(goButton().textContent).toBe('Begin')
    act(() => goButton().click())
    expect(startFlow).toHaveBeenCalledWith(['d1'])
  })

  it('a finished session moves the queue on to the next one', () => {
    setS({ workouts: [logged('d1')] })
    mount()
    expect(title()).toBe('US W1 D2')
  })

  it('own routines on the weekday ride along beside the queue session', () => {
    setS({ week: { [wd]: ['own'] } })
    mount()
    expect(title()).toBe('US W1 D1 + Core')
  })

  it('a rest override for today wins', () => {
    setS({ dayPlan: { [todayISO()]: 'rest' } })
    mount()
    expect(title()).toBe('Rest day')
  })

  it('a session pinned to today is the day\'s session and reads as rescheduled', () => {
    setS({ dayPlan: { [todayISO()]: 'd3' } })
    mount()
    expect(title()).toBe('US W1 D3')
    expect(kicker()).toBe('Today · rescheduled')
  })

  it('a fulfilled pin, pinned to today and done on an earlier day, is no override', () => {
    setS({ dayPlan: { [todayISO()]: 'd1' }, workouts: [logged('d1')] })
    mount()
    expect(title()).toBe('US W1 D2')
  })

  it('a malformed queue from another client falls back to the weekday plan', () => {
    setS({ queue: { ids: 'd1' }, week: { [wd]: ['own'] } })
    mount()
    expect(title()).toBe('Core')
  })

  it('before startsOn today rests and names the day the week starts with', () => {
    setS({ queue: queue({ startsOn: daysFromToday(2) }) })
    mount()
    expect(title()).toBe('Rest day')
    expect(note()).toMatch(/^Next session: \w+, US W1 D1$/)
  })

  it('a loop managed here never names a weekday for the next session', () => {
    setS({ queue: queue({ startsOn: daysFromToday(2), rotationId: 'r1' }) })
    mount()
    expect(title()).toBe('Rest day')
    expect(note()).toBeUndefined()
  })

  it('Rotation chosen with nothing built yet says so and points to Plan', () => {
    setS({ queue: null, rotation: null, scheduleMode: 'rotation', week: {} })
    mount()
    expect(note()).toContain('No rotation yet')
  })

  it('a freestyle session on a planned day leaves the plan offered', () => {
    const now = Date.now()
    setS({ queue: null, week: { [wd]: ['own'] }, workouts: [{ id: 'f', d: todayISO(), start: now - 3600000, end: now - 3000000, routineIds: [], name: 'Freestyle', entries: [] }] })
    mount()
    expect(title()).toBe('Core')
    expect(goButton().textContent).toBe('Begin')
  })

  it('the planned routine done today reads as done', () => {
    const now = Date.now()
    setS({ queue: null, week: { [wd]: ['own'] }, workouts: [{ id: 'c', d: todayISO(), start: now - 3600000, end: now, routineIds: ['own'], routineId: 'own', name: 'Core', entries: [] }] })
    mount()
    expect(kicker()).toBe('Today · Done')
    expect(title()).toBe('Core')
  })

  it('a session in progress wins and takes you back to it', () => {
    setS({ active: { id: 'a', name: 'US W1 D1', start: Date.now(), cur: 0, entries: [], routineIds: ['d1'] } })
    mount()
    expect(goButton().textContent).toBe('Resume')
    act(() => goButton().click())
    expect(nav).toHaveBeenCalledWith('/workout')
    expect(startFlow).not.toHaveBeenCalled()
  })

  it('an open editor on a saved workout reads as an edit', () => {
    setS({ active: { id: 'a', name: 'Push', start: Date.now(), cur: 0, entries: [], routineIds: ['d1'], editingWorkoutId: 'w1' } })
    mount()
    expect(goButton().textContent).toBe('Edit')
  })

  it('no days at all offers the starter plan', () => {
    setS({ routines: [], queue: null })
    mount()
    expect(title()).toBe('No plan yet')
  })
})

describe('Home — the header counts the week', () => {
  it('counts the coach sessions done, wherever in the calendar they fell', () => {
    const since = Date.now() - 10 * 86400000, start = since + 3600000
    setS({ queue: queue({ since, startsOn: daysFromToday(-9) }), workouts: [{ ...logged('d1'), d: isoOf(new Date(start)), start, end: start + 3600000 }] })
    mount()
    expect(week()).toBe('Week 1 of 3')
  })

  it('counts your own day beside the coach week, planned and done', () => {
    const now = Date.now()
    const core = { id: 'w-own', d: todayISO(), start: now - 3600000, end: now, routineIds: ['own'], routineId: 'own', name: 'Core', entries: [] }
    setS({ week: { [wd]: ['own'] }, workouts: [logged('d1'), core] })
    mount()
    expect(week()).toBe('Week 2 of 4')
    expect(host.querySelectorAll('.hm-streak .pips i').length).toBe(4)
  })
})

describe('Home — the narrow button', () => {
  it('opens the other workouts on today', () => {
    const open = vi.fn()
    useUI.setState({ openSheet: open })
    setS()
    mount()
    act(() => host.querySelector('.hm-alt').click())
    expect(open).toHaveBeenCalledTimes(1)
  })

  it('a day tapped opens what can be done with it: its plan, a past workout, a weigh-in', () => {
    setS()
    mount()
    menuSheet.mockClear()
    const past = daysFromToday(-1)
    const cell = host.querySelector(`.cell[data-iso="${past}"]`)
    if (!cell) return   // the first of the month: yesterday is on the other page
    act(() => cell.click())
    expect(menuSheet).toHaveBeenCalledTimes(1)
    const { items, title } = menuSheet.mock.calls[0][0]
    expect(title).toBeTruthy()
    expect(items.map(i => i.label)).toEqual(expect.arrayContaining(['Change the plan for this day', 'Log a past workout', 'Log body weight', 'Body measurements']))
    items.find(i => i.label === 'Change the plan for this day').onClick()
    expect(dayOverrideSheet).toHaveBeenCalledWith(past)
  })

  it('a future day offers only its plan', () => {
    setS()
    mount()
    menuSheet.mockClear()
    const next = daysFromToday(1)
    const cell = host.querySelector(`.cell[data-iso="${next}"]`)
    if (!cell) return   // the last of the month
    act(() => cell.click())
    expect(menuSheet.mock.calls[0][0].items.map(i => i.label)).toEqual(['Change the plan for this day'])
  })

  it('a sideways swipe over the month turns it, a page scroll does not', () => {
    setS()
    mount()
    const month = () => host.querySelector('.hm-ctitle .m').textContent
    const cal = host.querySelector('.hm-cal')
    const touch = (type, x, y) => {
      const e = new Event(type, { bubbles: true })
      Object.assign(e, type === 'touchstart' ? { touches: [{ clientX: x, clientY: y }] } : { changedTouches: [{ clientX: x, clientY: y }] })
      act(() => cal.dispatchEvent(e))
    }
    const before = month()
    touch('touchstart', 300, 300); touch('touchend', 290, 120)      // up the page
    expect(month()).toBe(before)
    touch('touchstart', 300, 300); touch('touchend', 150, 310)      // to the left: the next month
    expect(month()).not.toBe(before)
    touch('touchstart', 150, 300); touch('touchend', 300, 300)      // back
    expect(month()).toBe(before)
  })

  it('on another day it brings the card back to today', () => {
    setS()
    mount()
    const other = host.querySelector(`.cell[data-iso="${daysFromToday(1)}"]`) || host.querySelector(`.cell[data-iso="${daysFromToday(-1)}"]`)
    act(() => other.click())
    expect(kicker()).not.toMatch(/^Today/)
    act(() => host.querySelector('.hm-alt').click())
    expect(kicker()).toMatch(/^Today/)
  })
})

describe('DayPickerSheet', () => {
  const sheet = () => act(() => root.render(<DayPickerSheet close={() => {}} nav={nav} />))
  const programs = [{ id: 'p1', name: 'US', emoji: 'barbell', days: ['d1', 'd2', 'd3'] }]

  it('picking a day makes it today\'s session through the per-date override', () => {
    setS({ queue: null, programs, activeProgramId: 'p1' })
    sheet()
    const row = [...host.querySelectorAll('.dr .tx')].find(b => b.textContent.startsWith('US W1 D2'))
    act(() => row.click())
    expect(useStore.getState().S.dayPlan[todayISO()]).toBe('d2')
  })

  it('a session in progress is not replaced: the pick goes back to it', () => {
    setS({ queue: null, programs, activeProgramId: 'p1', active: { id: 'a', name: 'x', start: Date.now(), cur: 0, entries: [] } })
    sheet()
    act(() => host.querySelector('.dr .tx').click())
    expect(nav).toHaveBeenCalledWith('/workout')
    expect(useStore.getState().S.dayPlan[todayISO()]).toBeUndefined()
  })

  it('your own workout opens the Start screen without starting anything', () => {
    setS({ queue: null, programs, activeProgramId: 'p1' })
    sheet()
    act(() => host.querySelector('.dr.free').click())
    expect(nav).toHaveBeenCalledWith('/workout')
    expect(startFlow).not.toHaveBeenCalled()
  })

  it('the circle at the end of a day opens its palette and a swatch colours the day', () => {
    setS({ queue: null, programs, activeProgramId: 'p1' })
    sheet()
    act(() => host.querySelector('.dr .clr').click())
    const swatches = host.querySelectorAll('.pal button')
    expect(swatches.length).toBe(8)
    act(() => swatches[4].click())
    expect(useStore.getState().S.routines.find(r => r.id === 'd1').color).toBe(swatches[4].getAttribute('aria-label'))
  })
})
