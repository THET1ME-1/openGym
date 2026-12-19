// @vitest-environment happy-dom
// Fork: the screen the Start button opens with no workout running, in Home's parts: today's day as
// Home's day card with its own Start, the other days as one block of rows with a round play button,
// and the freestyle workout under them.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEF, useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { todayISO } from '../lib/format.js'

vi.mock('../lib/sound.js', () => ({ beep: vi.fn(), chime: vi.fn(), vibrate: vi.fn(), alertBuzz: vi.fn(), unlock: vi.fn() }))
vi.mock('../lib/api.js', () => ({ api: vi.fn(() => Promise.resolve({})), appBase: () => '/' }))
const flow = vi.hoisted(() => ({ startFlow: vi.fn() }))
vi.mock('../sheets.jsx', async orig => ({ ...(await orig()), startFlow: flow.startFlow }))

const { default: Workout } = await import('./Workout.jsx')
globalThis.IS_REACT_ACT_ENVIRONMENT = true

const routine = (id, name, n) => ({ id, name, ex: Array.from({ length: n }, (_, i) => ({ id: ['0025', '0027', '0032'][i], sets: 3, reps: 10, weight: 0 })) })
let root, host
function render(patch) {
  const S = JSON.parse(JSON.stringify(DEF))
  Object.assign(S, { routines: [routine('a', 'Push', 3), routine('b', 'Pull', 2)] }, patch)
  useStore.setState({ S, user: null })
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  act(() => root.render(<MemoryRouter><Workout /></MemoryRouter>))
}
beforeEach(() => { useUI.setState({ sheets: [] }); flow.startFlow.mockClear() })
afterEach(() => { act(() => root.unmount()); host.remove() })

describe('start chooser', () => {
  it('puts today on a day card with its Start, and the other days below with a play button each', () => {
    render({ week: { [new Date().getDay()]: ['a'] } })
    const card = host.querySelector('.wk-today')
    expect(card.textContent).toContain('Push')
    act(() => card.querySelector('.hm-go').click())
    expect(flow.startFlow).toHaveBeenLastCalledWith(['a'])
    const rows = [...host.querySelectorAll('.wk-others .hm-ri')]
    expect(rows.map(r => r.textContent)).toEqual([expect.stringContaining('Pull')])
    act(() => rows[0].click())
    expect(flow.startFlow).toHaveBeenLastCalledWith(['b'])
  })

  it('on a rest day lists every day and offers the freestyle workout', () => {
    render({})
    expect(host.querySelector('.wk-today')).toBeNull()
    expect(host.querySelectorAll('.wk-others .hm-ri')).toHaveLength(2)
    act(() => host.querySelector('.wk-free').click())
    expect(flow.startFlow).toHaveBeenLastCalledWith([])
  })
})
