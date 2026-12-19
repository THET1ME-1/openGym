// @vitest-environment happy-dom
// Stats (fork redesign): the all-time count on the open page, the abacus of periods with a bead
// per workout, a rod tapped as the period of the blocks under it, the ways to the old charts.
// The counting itself is lib/stats-overview.test.js.
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { todayISO } from '../lib/format.js'

const mocks = vi.hoisted(() => ({ S: null, nav: vi.fn() }))
vi.mock('../store/useStore.js', () => ({ useStore: selector => selector({ S: mocks.S }) }))
vi.mock('react-router-dom', () => ({ useNavigate: () => mocks.nav }))
vi.mock('../sheets.jsx', () => ({ bwSheet: vi.fn() }))
vi.mock('../components/ReportSheet.jsx', () => ({ reportSheet: vi.fn() }))
vi.mock('../components/BodyMap.jsx', () => ({ default: () => <div className="bodymap" />, BodyMapLegend: () => null }))
import StatsOverview from './StatsOverview.jsx'

const BENCH = '0025', SQUAT = '0043'
const iso = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10) }
const wk = (d, id, w) => ({ id: d + id, d, start: new Date(d + 'T18:00:00').getTime(), end: new Date(d + 'T19:00:00').getTime(), entries: [{ id, sets: [{ w, r: 5, done: true }, { w, r: 5, done: true }] }] })

let host, root
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  mocks.nav.mockClear()
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); host.remove() })
const mount = workouts => {
  mocks.S = { unit: 'kg', weekStart: 1, body: 'male', workouts, bodyweight: [{ d: iso(40), w: 80 }, { d: iso(2), w: 78.5 }], measurements: [] }
  act(() => root.render(<StatsOverview />))
}
const today = todayISO()

describe('Stats — the top', () => {
  it('the count of all workouts in big figures, and the road to the next round number', () => {
    mount([wk(iso(70), BENCH, 60), wk(iso(40), SQUAT, 80), wk(iso(3), BENCH, 65)])
    expect(host.querySelector('.st-giant > b').textContent).toBe('3')
    expect(host.querySelector('.st-road .tx').textContent).toBe('7 more to workout number 10')
    expect(host.querySelectorAll('.st-road .bd i')).toHaveLength(10)
    expect(host.querySelectorAll('.st-road .bd i.no')).toHaveLength(7)
  })

  it('a bead per workout on its month, coloured by what it trained', () => {
    mount([wk(iso(3), BENCH, 60), wk(iso(2), SQUAT, 80)])
    const rod = host.querySelector(`.rod[data-key="${today.slice(0, 7)}"]`)
    expect(rod.classList.contains('on')).toBe(true)
    const beads = [...rod.querySelectorAll('.stk i')]
    expect(beads.length).toBeGreaterThanOrEqual(1)
    expect(beads.map(b => b.style.getPropertyValue('--c'))).toEqual(expect.arrayContaining(['#f4da57']))
  })

  it('weeks and years are a tap away, and a rod tapped is the period below', () => {
    mount([wk(iso(70), BENCH, 60), wk(iso(3), BENCH, 65)])
    act(() => [...host.querySelectorAll('.st-tabs button')].find(b => b.textContent === 'Years').click())
    expect(host.querySelector('.rod.pile.on').dataset.key).toBe(today.slice(0, 4))
    act(() => [...host.querySelectorAll('.st-tabs button')].find(b => b.textContent === 'Months').click())
    const older = iso(70).slice(0, 7)
    act(() => host.querySelector(`.rod[data-key="${older}"]`).click())
    expect(host.querySelector(`.rod[data-key="${older}"]`).classList.contains('on')).toBe(true)
    expect(host.querySelector('.st-pick .pv').textContent).toMatch(/^1 workout/)
  })
})

describe('Stats — under the abacus', () => {
  it('records of the chosen period, strength and habits all time, the body weight and its change', () => {
    const lifts = [50, 52, 54, 58, 60, 62].map((w, i) => wk(iso(60 - i * 10), BENCH, w))
    mount(lifts)
    expect(host.textContent).toContain('Records')
    expect(host.textContent).toContain('How strength grows')
    expect(host.querySelector('.st-lift .ch').textContent).toMatch(/^\+\d+%$/)
    expect(host.querySelectorAll('.st-wd .c')).toHaveLength(7)
    expect(host.querySelector('.st-bw .val b').textContent).toBe('78.5 kg')
  })

  it('the links lead to measurements, photos, balance, history and the old charts', () => {
    mount([wk(iso(3), BENCH, 60)])
    const to = [...host.querySelectorAll('.st-links button')].map(b => { b.click(); return mocks.nav.mock.calls.at(-1)[0] })
    expect(to).toEqual(['/measurements', '/progress-photos', '/structural-balance', '/history', '/stats/more'])
  })

  it('nothing logged yet: no abacus, a word on where the first workout goes', () => {
    mount([])
    expect(host.querySelector('.st-abacus')).toBe(null)
    expect(host.querySelector('.st-first').textContent).toBe('Your first workout lands here as a bead.')
  })
})
