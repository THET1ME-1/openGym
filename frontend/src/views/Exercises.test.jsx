// @vitest-environment happy-dom
// The Exercises tab (fork redesign, views/Exercises.jsx): every job of the old Library has its
// way in — search with its count and ×, body parts, favourites first, the next page as you
// scroll, "+" to the plan, your own exercise from the search, the Filter sheet — and the block
// of the exercises you have done, newest first.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EXDB } from '../lib/exercises.js'
import { useUI } from '../store/useUI.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

const mocks = vi.hoisted(() => {
  const state = { S: null }
  state.snapshot = () => ({ S: state.S, user: null, update: mut => { const next = structuredClone(state.S); mut(next); state.S = next } })
  return state
})
vi.mock('../store/useStore.js', () => {
  const useStore = selector => selector ? selector(mocks.snapshot()) : mocks.snapshot()
  useStore.getState = mocks.snapshot
  return { useStore }
})
vi.mock('react-router-dom', () => ({ useNavigate: () => mocks.nav }))
vi.mock('../sheets.jsx', () => ({ exerciseDetailSheet: vi.fn(), addToRoutineSheet: vi.fn(), customExSheet: vi.fn() }))

const sheets = await import('../sheets.jsx')
const { default: Exercises, useExFilter } = await import('./Exercises.jsx')

// IntersectionObserver that fires only when the test says the button came into view
const observers = []
class FakeIntersectionObserver {
  constructor(cb) { this.cb = cb; this.els = new Set(); observers.push(this) }
  observe(el) { this.els.add(el) }
  disconnect() { this.els.clear() }
}
const comeIntoView = () => act(() => observers.filter(o => o.els.size).forEach(o => o.cb([{ isIntersecting: true }])))

const mounted = []
function render(node = <Exercises />) {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  mounted.push(root)
  act(() => root.render(node))
  return host
}
const rows = host => [...host.querySelectorAll('.ex-all .list > .item')]
const names = host => rows(host).map(el => el.querySelector('.tt').textContent)
const chip = (host, text) => [...host.querySelectorAll('.ex-parts .chip')].find(b => b.textContent === text)
const type = (host, text) => {
  const input = host.querySelector('.ex-pill input')
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  act(() => { setter.call(input, text); input.dispatchEvent(new Event('input', { bubbles: true })) })
}
const done = (w = 50, r = 10) => ({ w, r, done: true })
const workout = (d, ...ids) => ({ d, start: new Date(d + 'T18:00:00').getTime(), entries: ids.map(id => ({ id, sets: [done()] })) })

beforeEach(() => {
  mocks.nav = vi.fn()
  mocks.S = { unit: 'kg', lang: 'en', routines: [], workouts: [], customEx: [], exWeights: {}, equipProfiles: [], activeEquipId: null, equipFilterOn: false }
  useUI.setState({ sheets: [], toastMsg: '' })
  useExFilter.setState({ cat: '', eq: '', showAll: false })
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver)
  observers.length = 0
  vi.clearAllMocks()
  document.body.innerHTML = ''
})
afterEach(() => {
  act(() => { mounted.splice(0).forEach(root => root.unmount()) })
  vi.unstubAllGlobals()
})

describe('Exercises tab', () => {
  it('opens on the whole catalogue with its count, 40 rows, and loads the next 40 as you scroll', () => {
    const host = render()
    expect(host.querySelector('.ex-all .lib-count').textContent).toBe(`${EXDB.length} exercises with animations`)
    expect(rows(host)).toHaveLength(40)
    comeIntoView()
    expect(rows(host)).toHaveLength(80)
  })

  it('puts favourites first with a star, inside a body part too, never pulling one in from elsewhere', () => {
    const chest = EXDB.filter(e => e.bp === 'chest')
    const other = EXDB.find(e => e.bp !== 'chest')
    mocks.S.favEx = [chest[4].id, other.id]
    const host = render()
    expect(rows(host)[0].querySelector('.fav-star')).not.toBeNull()
    act(() => chip(host, 'Chest').click())
    expect(names(host)[0]).toBe(chest[4].n)
    expect(names(host)).not.toContain(other.n)
  })

  it('shows a live count and a × while searching, and the × clears it', () => {
    const host = render()
    expect(host.querySelector('.ex-count')).toBeNull()
    type(host, 'face pull')
    const count = host.querySelector('.ex-count')
    // the results only, not the similar ones listed under them
    expect(count.textContent).toBe(String(host.querySelector('.ex-all .list').children.length))
    act(() => host.querySelector('.ex-clear').click())
    expect(host.querySelector('.ex-pill input').value).toBe('')
    expect(host.querySelector('.ex-count')).toBeNull()
  })

  it('offers what comes close when nothing matches, and your own exercise named from the search', () => {
    const host = render()
    type(host, 'dumbbell curl qwxz')
    expect(host.querySelector('.similar-label').textContent).toBe('No exact match. These come close:')
    const create = [...host.querySelectorAll('button')].find(b => b.textContent.startsWith('Create “'))
    act(() => create.click())
    expect(sheets.customExSheet).toHaveBeenCalledWith(null, expect.any(Function), 'dumbbell curl qwxz')
  })

  it('"+" adds to the plan without opening the exercise, a tap on the row opens it', () => {
    const host = render()
    act(() => rows(host)[0].querySelector('.ex-add').click())
    expect(sheets.addToRoutineSheet).toHaveBeenCalledTimes(1)
    expect(sheets.exerciseDetailSheet).not.toHaveBeenCalled()
    act(() => rows(host)[0].click())
    expect(sheets.exerciseDetailSheet).toHaveBeenCalledTimes(1)
  })

  it('lists your exercises newest first, four until you open them all, and hides them while searching', () => {
    const ids = EXDB.slice(0, 6).map(e => e.id)
    mocks.S.workouts = [workout('2026-10-01', ids[0], ids[1], ids[2]), workout('2026-10-05', ids[3], ids[4]), workout('2026-10-09', ids[5], ids[0])]
    const host = render()
    const mine = () => [...host.querySelectorAll('.ex-mine .hm-ri')]
    expect(mine()).toHaveLength(4)
    expect(mine()[0].textContent).toContain(EXDB[0].n)
    expect(mine()[1].textContent).toContain(EXDB[5].n)
    act(() => [...host.querySelectorAll('.ex-mine .rh button')][0].click())
    expect(mine()).toHaveLength(6)
    type(host, 'press')
    expect(host.querySelector('.ex-mine')).toBeNull()
  })

  it('"By muscle" goes to the muscle screen', () => {
    const host = render()
    act(() => chip(host, 'By muscle').click())
    expect(mocks.nav).toHaveBeenCalledWith('/muscles')
  })

  it('the Filter sheet narrows by type, shows the count on the button and resets', () => {
    const host = render()
    act(() => host.querySelector('button[aria-label="Filter"]').click())
    const sheet = useUI.getState().sheets.at(-1)
    const top = render(sheet.render(() => {}))
    // the long list of types folds to the first few, the rest one tap away
    expect([...top.querySelectorAll('.ex-fchips button')].find(b => b.textContent === 'Stretching')).toBeUndefined()
    act(() => [...top.querySelectorAll('.ex-morebtn')][0].click())
    const stretch = [...top.querySelectorAll('.ex-fchips button')].find(b => b.textContent === 'Stretching')
    act(() => stretch.click())
    expect(useExFilter.getState().cat).toBe('stretching')
    act(() => { mounted[0].render(<Exercises />) })
    expect(host.querySelector('.ex-badge').textContent).toBe('1')
    expect(rows(host).length).toBeGreaterThan(0)
    act(() => [...top.querySelectorAll('button')].find(b => b.textContent === 'Reset').click())
    expect(useExFilter.getState().cat).toBe('')
  })

  it('the Filter sheet switches the list to cards and back', () => {
    const host = render()
    act(() => host.querySelector('button[aria-label="Filter"]').click())
    const top = render(useUI.getState().sheets.at(-1).render(() => {}))
    act(() => [...top.querySelectorAll('.ex-seg button')].find(b => b.textContent === 'Cards').click())
    expect(mocks.S.exerciseView).toBe('cards')
    act(() => { mounted[0].render(<Exercises />) })
    expect(host.querySelector('.ex-all .list').classList.contains('ex-grid')).toBe(true)
  })
})
