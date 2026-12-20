// Fork: "Each arm on its own" switched on or off inside a session, from the workout screen.
import { describe, expect, test } from 'vitest'
import { withEntrySides } from './workout-model.js'

const entry = () => ({ id: '0192', target: { sets: 3, reps: 12, weight: 2.5 }, sets: [
  { w: 2.5, r: 12, done: true },
  { w: 2.5, r: 12, done: false },
  { w: 2.5, r: 12, done: false, phase: 'warmup' },
] })

describe('each arm on its own, in a session', () => {
  test('on: every set still to do splits into left and right, each doing the reps you planned', () => {
    const e = withEntrySides(entry(), true)
    expect(e.target.side).toBe(true)
    expect(e.sets[0]).toEqual({ w: 2.5, r: 12, done: true })
    expect(e.sets[1].sides).toEqual({ L: { w: 2.5, r: 12, done: false }, R: { w: 2.5, r: 12, done: false } })
    expect(e.sets[1].r).toBe(24)
    expect(e.sets[2].phase).toBe('warmup')
    expect(e.sets[2].sides.L.r).toBe(12)
  })
  test('off: each set still to do is one set again, at the heavier side and the reps of one arm', () => {
    const on = withEntrySides(entry(), true)
    on.sets[1].sides.L.r = 12; on.sets[1].sides.R.r = 10; on.sets[1].sides.R.w = 3
    const off = withEntrySides(on, false)
    expect(off.target.side).toBeUndefined()
    expect(off.sets[1]).toEqual({ w: 3, r: 12, done: false })
    expect(off.sets[0]).toEqual({ w: 2.5, r: 12, done: true })
  })
  test('a set with one side done is left as it is', () => {
    const on = withEntrySides(entry(), true)
    on.sets[1].sides.L.done = true
    const off = withEntrySides(on, false)
    expect(off.sets[1].sides.L.done).toBe(true)
  })
  test('nothing changes when it is already that way', () => {
    const e = entry()
    expect(withEntrySides(e, false)).toEqual(e)
  })
})
