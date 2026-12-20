// Fork: "Each arm on its own" switched on or off inside a session, from the workout screen.
import { describe, expect, test } from 'vitest'
import { withEntrySides, withConfigSides } from './workout-model.js'

// The app's own reading of a per-side config (lib/history.js isPerSide): its reps are the total
// over both sides. Switching it on asks for the same work from each arm, so the total doubles.
describe('each arm on its own, in an exercise config', () => {
  test('on: the reps asked for are per arm, so the both-sides total doubles', () => {
    expect(withConfigSides({ id: 'x', sets: 3, reps: 12, weight: 2.5 }, true)).toEqual({ id: 'x', sets: 3, reps: 24, weight: 2.5, side: true })
    expect(withConfigSides({ id: 'x', reps: 12, repsMin: 8, repsMax: 12 }, true)).toEqual({ id: 'x', reps: 24, repsMin: 16, repsMax: 24, side: true })
  })
  test('off: back to the reps of one arm', () => {
    expect(withConfigSides({ id: 'x', reps: 24, repsMin: 16, side: true }, false)).toEqual({ id: 'x', reps: 12, repsMin: 8 })
  })
  test('already that way: the same config', () => {
    const c = { id: 'x', reps: 24, side: true }
    expect(withConfigSides(c, true)).toBe(c)
    const d = { id: 'x', reps: 12 }
    expect(withConfigSides(d, false)).toBe(d)
  })
  test('a hold is done once per side, nothing to double', () => {
    expect(withConfigSides({ id: 'x', mode: 'time', sec: 30 }, true)).toEqual({ id: 'x', mode: 'time', sec: 30, side: true })
  })
})

const entry = () => ({ id: '0192', target: { sets: 3, reps: 12, weight: 2.5 }, sets: [
  { w: 2.5, r: 12, done: true },
  { w: 2.5, r: 12, done: false },
  { w: 2.5, r: 12, done: false, phase: 'warmup' },
] })

describe('each arm on its own, in a session', () => {
  test('on: every set still to do splits into left and right, each doing the reps you planned', () => {
    const e = withEntrySides(entry(), true)
    expect(e.target.side).toBe(true)
    expect(e.target.reps).toBe(24)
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
    expect(off.target.reps).toBe(12)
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
