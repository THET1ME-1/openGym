// @vitest-environment happy-dom
// Fork: the workout screen of the approved mockup, on the Focus layout. What the owner asked for:
// plates put on left and right with the bar adding up to the set's weight, a lever machine asked
// once (plates or a pin stack), each arm on its own, Done one side at a time, the rest in the place
// of Done, and the bars of your own kept for good.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Workout from './Workout.jsx'
import { DEF, useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { EXIDX } from '../lib/exercises.js'
import { withPlatePairs } from '../lib/plates.js'

vi.mock('../lib/sound.js', () => ({ beep: vi.fn(), vibrate: vi.fn(), unlock: vi.fn() }))
vi.mock('../lib/api.js', () => ({ api: vi.fn(() => Promise.resolve({})) }))

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const clone = value => JSON.parse(JSON.stringify(value))
// the owner's Day 1: a Smith incline press, a lever chest press, a one-arm cable raise
const SMITH = '0757', LEVER = '1301', CABLE = '0192'

let root, container, pageRoot, pageContainer

function mount(entries, over = {}) {
  const S = clone(DEF)
  S.unit = 'kg'
  Object.assign(S, over)
  S.active = { id: 'fork-focus', d: '2026-12-20', start: Date.now(), routineId: null, name: 'Day 1', bw: null, cur: 0, workoutView: 'focus', entries }
  useStore.setState({ S, user: null })
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root.render(<MemoryRouter><Workout /></MemoryRouter>))
}
// The page or sheet on top, rendered on its own the way Modals.jsx would.
function top() {
  const sheet = useUI.getState().sheets.at(-1)
  if (pageRoot) act(() => pageRoot.unmount())
  pageContainer?.remove()
  pageContainer = document.createElement('div')
  document.body.appendChild(pageContainer)
  pageRoot = createRoot(pageContainer)
  act(() => pageRoot.render(sheet.render(() => useUI.getState().closeSheet(sheet.id))))
  return pageContainer
}
const click = el => act(() => el.dispatchEvent(new MouseEvent('click', { bubbles: true })))
const sets = () => useStore.getState().S.active.entries[0].sets
const entry = (id, rows, target = {}) => ({ id, target: { sets: rows.length, reps: 8, weight: rows[0].w, ...target }, sets: rows })

beforeEach(() => { useUI.setState({ sheets: [], toastMsg: '', timer: null, work: null }) })
afterEach(() => {
  if (pageRoot) act(() => pageRoot.unmount())
  pageContainer?.remove()
  if (root) act(() => root.unmount())
  container?.remove()
  pageRoot = pageContainer = root = container = null
  useUI.getState().stopRest()
})

it('the exercises used here are what the tests assume', () => {
  expect(EXIDX[SMITH].eq).toBe('smith machine')
  expect(EXIDX[LEVER].eq).toBe('leverage machine')
  expect(EXIDX[CABLE].eq).toBe('cable')
})

describe('plates on the bar', () => {
  it('draws the bar, and the plates put on make the weight with the bar', () => {
    mount([entry(SMITH, [{ w: 49, r: 8, done: false }, { w: 49, r: 8, done: false }])], { barWeights: { [SMITH]: 9 } })
    expect(container.querySelector('.wf-rig .focus-badge.plate').textContent).toContain('20 per side')
    click(container.querySelector('button.wf-rig'))
    const page = top()
    const plate = w => [...page.querySelectorAll('.pp-plate')].find(b => b.textContent === String(w))
    click(plate(5))
    expect(page.querySelector('.pp-total').textContent).toContain('59')
    // the left side alone
    click([...page.querySelectorAll('.pp-sides button')].find(b => b.textContent === 'Left'))
    click(plate(2.5))
    expect(page.querySelector('.pp-total').textContent).toContain('61.5')
    click(page.querySelector('.pp-go .hm-go'))
    expect(sets()[0]).toMatchObject({ w: 61.5, pl: { L: [20, 5, 2.5], R: [20, 5] } })
    // the set still to do takes the same plates
    expect(sets()[1]).toMatchObject({ w: 61.5, pl: { L: [20, 5, 2.5], R: [20, 5] } })
  })

  it('a plate on the bar comes off at a tap, on both sides while they are alike', () => {
    mount([entry(SMITH, [{ w: 59, r: 8, done: false, pl: { L: [20, 5], R: [20, 5] } }])], { barWeights: { [SMITH]: 9 } })
    click(container.querySelector('button.wf-rig'))
    const page = top()
    click(page.querySelectorAll('.rig-plate.tap')[1])   // the left 5
    expect(page.querySelector('.pp-total').textContent).toContain('49')
  })

  it('with every size at hand, your 50 on a 9 kg Smith is 20 and 0.5 a side', () => {
    mount([entry(SMITH, [{ w: 50, r: 8, done: false }])], { barWeights: { [SMITH]: 9 } })
    expect(container.querySelector('.wf-rig .focus-badge.plate').textContent).toContain('20 + 0.5 per side')
    expect(container.querySelector('.wf-rig .short')).toBeNull()
  })

  it('says what is missing when the plates you counted cannot make the weight', () => {
    // a count of your own (here the standard set, no 0.5) is what the screen goes by
    mount([entry(SMITH, [{ w: 50, r: 8, done: false }])], { barWeights: { [SMITH]: 9 }, plates: withPlatePairs({ unit: 'kg' }, 20, 6, 1) })
    expect(container.querySelector('.wf-rig .short').textContent).toContain('1 kg short')
  })
})

describe('your bars', () => {
  it('lists 0 and the gym bars, adds one and keeps it, and the exercise picks it', () => {
    mount([entry(SMITH, [{ w: 49, r: 8, done: false }])])
    click(container.querySelector('button.wf-rig'))
    let page = top()
    const bars = () => [...page.querySelectorAll('.pp-bars button.num')].map(b => b.textContent)
    expect(bars()).toEqual(['0', '7.5', '9', '10', '15', '20'])
    click(page.querySelector('.pp-bars button.add'))
    expect(useStore.getState().S.barList.kg).toEqual([0, 7.5, 10, 15, 20, 25])
    page = top()
    expect(page.querySelectorAll('.pp-brow input')).toHaveLength(5)
    click(page.querySelectorAll('.pp-brow .del')[0])
    expect(useStore.getState().S.barList.kg).toEqual([0, 10, 15, 20, 25])
  })

  it('0 is no bar, stored as such, and only with Save', () => {
    mount([entry(SMITH, [{ w: 49, r: 8, done: false }])])
    click(container.querySelector('button.wf-rig'))
    const page = top()
    click([...page.querySelectorAll('.pp-bars button.num')].find(b => b.textContent === '0'))
    expect(useStore.getState().S.barWeights?.[SMITH]).toBeUndefined()
    expect(page.querySelector('.pp-total').textContent).toContain('40')
    click(page.querySelector('.pp-go .hm-go'))
    expect(useStore.getState().S.barWeights[SMITH]).toBe(0)
    expect(sets()[0].w).toBe(40)
  })
})

describe('a lever machine', () => {
  it('asks once whether it takes plates or runs on a stack, and remembers', () => {
    mount([entry(LEVER, [{ w: 70, r: 10, done: false }])])
    const ask = container.querySelector('.wf-ask')
    expect(ask).toBeTruthy()
    click(ask.querySelector('button'))
    expect(useStore.getState().S.loadKind[LEVER].kind).toBe('pairs')
    expect(container.querySelector('.wf-ask')).toBeNull()
    expect(container.querySelector('.wf-rig .focus-badge.plate').textContent).toContain('per side')
    expect(container.querySelector('.wf-rig .focus-badge.plate').textContent).not.toContain('Bar')
  })

  it('answered stack: a pin stack where a slab sets the weight', () => {
    mount([entry(LEVER, [{ w: 50, r: 10, done: false }])])
    click(container.querySelectorAll('.wf-ask button')[1])
    expect(useStore.getState().S.loadKind[LEVER].kind).toBe('none')
    click(container.querySelector('.rig-slab[aria-label="55 kg"]'))
    expect(sets()[0].w).toBe(55)
  })
})

describe('each arm on its own', () => {
  it('is one tap in the sheet, and Done then goes one arm at a time', () => {
    mount([entry(CABLE, [{ w: 2.5, r: 12, done: false }])])
    click(container.querySelector('button[aria-label="More"]'))
    const sheet = top()
    click([...sheet.querySelectorAll('.menu-item')].find(el => el.querySelector('.tt')?.textContent === 'Each arm on its own'))
    expect(sets()[0].sides).toEqual({ L: { w: 2.5, r: 12, done: false }, R: { w: 2.5, r: 12, done: false } })
    expect(container.querySelector('.wf-go').textContent).toContain('Left')
    click(container.querySelector('.wf-go'))
    expect(sets()[0].sides.L.done).toBe(true)
    expect(sets()[0].sides.R.done).toBe(false)
  })
})

describe('each arm on its own, kept', () => {
  it('goes into the day it came from, reps per arm, so the next workout starts that way', () => {
    mount([{ ...entry(CABLE, [{ w: 2.5, r: 12, done: false }], { reps: 12 }), rid: 'r1' }], {
      routines: [{ id: 'r1', name: 'Day 1', ex: [{ id: CABLE, sets: 3, reps: 12, weight: 2.5, mode: 'reps' }] }],
    })
    click(container.querySelector('button[aria-label="More"]'))
    click([...top().querySelectorAll('.menu-item')].find(el => el.querySelector('.tt')?.textContent === 'Each arm on its own'))
    const S = useStore.getState().S
    expect(S.routines[0].ex[0]).toMatchObject({ side: true, reps: 24 })
    expect(S.active.entries[0].target).toMatchObject({ side: true, reps: 24 })
  })

  it('a slab of the stack sets both arms still to do', () => {
    mount([entry(CABLE, [{ w: 2.5, r: 24, done: false, sides: { L: { w: 2.5, r: 12, done: false }, R: { w: 2.5, r: 12, done: false } } }], { side: true })])
    click(container.querySelector('.rig-slab[aria-label="5 kg"]'))
    expect(sets()[0].sides.L.w).toBe(5)
    expect(sets()[0].sides.R.w).toBe(5)
  })
})

describe('plates from last time', () => {
  it('a set of the same weight opens with the plates put on last time', () => {
    mount([entry(SMITH, [{ w: 59, r: 8, done: false }])], {
      barWeights: { [SMITH]: 9 },
      workouts: [{ id: 'w1', d: '2026-12-18', start: 1, entries: [{ id: SMITH, sets: [{ w: 59, r: 8, done: true, pl: { L: [20, 5], R: [15, 10] } }] }] }],
    })
    expect(container.querySelector('.wf-rig .focus-badge.plate').textContent).toContain('Left 20 + 5')
    expect(container.querySelector('.wf-rig .focus-badge.plate').textContent).toContain('Right 15 + 10')
  })
})

describe('correcting a saved workout', () => {
  it('opens as the list, every set being ticked', () => {
    mount([entry(SMITH, [{ w: 49, r: 8, done: true }])], { workoutView: 'focus' })
    act(() => useStore.setState(s => ({ S: { ...s.S, active: { ...s.S.active, workoutView: undefined, editingWorkoutId: 'w1' } } })))
    expect(container.querySelector('[data-testid="focus-view"]')).toBeNull()
    expect(container.querySelector('[data-testid="workout-list"]')).toBeTruthy()
  })
})

describe('the rest in the place of Done', () => {
  it('counts down where Done was, skips, and keeps the docked bar away on this screen', () => {
    mount([entry(SMITH, [{ w: 49, r: 8, done: false }, { w: 49, r: 8, done: false }])])
    expect(document.body.classList.contains('wf-on')).toBe(true)
    act(() => useUI.getState().startRest(90))
    expect(container.querySelector('.wf-rest')).toBeTruthy()
    expect(container.querySelector('.wf-go')).toBeNull()
    click(container.querySelector('.wf-skip'))
    expect(useUI.getState().timer).toBeNull()
    expect(container.querySelector('.wf-go')).toBeTruthy()
  })
})
