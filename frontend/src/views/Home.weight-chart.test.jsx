// @vitest-environment happy-dom
// Issue #632 companion: the Home weight card reads the bodyweight entries by their own date —
// the change stamp `t` (fresh for a whole imported history) is not the day they were weighed. The
// fork's card shows the latest weigh-in and its change over a week (lib/home-calendar.js
// weightChange), so an import in any order and with one stamp must still name the right reading.
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { useStore } from '../store/useStore.js'
import Home from './Home.jsx'

vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }))
vi.mock('../sheets.jsx', () => ({
  starterPlanSheet: vi.fn(), bwSheet: vi.fn(), goalSheet: vi.fn(), dayOverrideSheet: vi.fn(),
  startFlow: vi.fn(), weighInsSheet: vi.fn(), workoutDetailSheet: vi.fn(),
}))

let host, root
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); host.remove() })

const mountWith = bodyweight => {
  useStore.setState(s => ({
    S: { ...s.S, routines: [], workouts: [], bodyweight, measurements: [], dayPlan: {}, week: {}, active: null, showWeightCard: true, unit: 'kg' },
    user: null,
  }))
  act(() => root.render(<Home />))
}

describe('Home body-weight card', () => {
  it('names the latest weigh-in by its date, not by the import stamp or the array order', () => {
    const stamp = Date.now()   // what the store's stampChange leaves on a fresh import
    mountWith([
      { d: '2022-12-08', w: 76.1, t: stamp },
      { d: '2021-01-05', w: 90, t: stamp },
      { d: '2022-12-01', w: 76.3, t: stamp },
    ])
    expect(host.querySelector('.hm-blk .big').textContent).toBe('76.1kg')
    expect(host.querySelector('.hm-blk .sub').textContent).toMatch(/^−0\.2 in a week/)
  })
})
