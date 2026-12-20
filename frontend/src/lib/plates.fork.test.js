// Fork: the weight is built from the plates you put on, left and right, instead of the plates
// being worked out from a typed weight. A lever machine is asked once: plates or a pin stack.
import { describe, expect, test } from 'vitest'
import { EXDB } from './exercises-data.js'
import { loadKindFor, platesOfSet, withSetPlates, baseWeightFor, asksLoadKind, platesAtHand, withPlatePairs } from './plates.js'

// The plates the plate screen offers and lays a weight out from: every size a gym stocks until
// you count your own (Settings → Equipment), then yours.
describe('plates at hand', () => {
  test('without your own count: every size, the small change plates too', () => {
    expect(platesAtHand({ unit: 'kg' }).map(p => p.w)).toEqual([25, 20, 15, 10, 5, 2.5, 2, 1.5, 1.25, 1, 0.5])
    expect(platesAtHand({ unit: 'lb' }).map(p => p.w)).toEqual([45, 35, 25, 15, 10, 5, 2.5, 1.25, 1, 0.5])
  })
  test('with it: yours', () => {
    const S = { unit: 'kg', plates: withPlatePairs({ unit: 'kg' }, 20, 4, 1) }
    expect(platesAtHand(S).map(p => p.w)).toContain(20)
    expect(platesAtHand(S).find(p => p.w === 20).n).toBe(4)
  })
  test('your Smith at 50 with a 9 kg bar is 20 and 0.5 a side, nothing missing', () => {
    expect(platesOfSet({ w: 50 }, 'pairs', 9, platesAtHand({ unit: 'kg' }))).toEqual({ L: [20, 0.5], R: [20, 0.5] })
  })
})

const lever = EXDB.find(e => e.eq === 'leverage machine' && !/assist/i.test(e.n)).id
const assisted = EXDB.find(e => e.eq === 'leverage machine' && /assist/i.test(e.n)).id
const barbell = EXDB.find(e => e.eq === 'barbell').id
const INV = [{ w: 20, n: 6 }, { w: 10, n: 6 }, { w: 5, n: 6 }, { w: 2.5, n: 6 }, { w: 1.25, n: 6 }]

describe('lever machines', () => {
  test('some take plates, some run on a stack: nothing is assumed, the screen asks once', () => {
    expect(loadKindFor({}, lever)).toBe('none')
    expect(asksLoadKind({}, lever)).toBe(true)
    expect(asksLoadKind({}, { id: lever, sets: 3 })).toBe(true)
  })
  test('once answered it is not asked again, either way', () => {
    expect(asksLoadKind({ loadKind: { [lever]: { kind: 'pairs', _ts: 1 } } }, lever)).toBe(false)
    expect(asksLoadKind({ loadKind: { [lever]: { kind: 'none', _ts: 1 } } }, lever)).toBe(false)
  })
  test('answered plates: per side with no bar', () => {
    const S = { loadKind: { [lever]: { kind: 'pairs', _ts: 1 } } }
    expect(loadKindFor(S, lever)).toBe('pairs')
    expect(baseWeightFor(S, lever)).toBe(0)
  })
  test('not asked for an assisted machine, a listed stack, or anything not a lever machine', () => {
    expect(asksLoadKind({}, assisted)).toBe(false)
    expect(asksLoadKind({ stackWeights: { [lever]: { unit: 'kg', weights: [5, 10], _ts: 1 } } }, lever)).toBe(false)
    expect(asksLoadKind({}, barbell)).toBe(false)
  })
})

describe('plates of a set', () => {
  test('the plates picked for a set are kept while they add up to its weight', () => {
    const set = { w: 49, r: 8, pl: { L: [20], R: [20] } }
    expect(platesOfSet(set, 'pairs', 9, INV)).toEqual({ L: [20], R: [20] })
  })
  test('the two sides may differ', () => {
    const set = { w: 35, pl: { L: [20], R: [10, 5] } }
    expect(platesOfSet(set, 'pairs', 0, INV)).toEqual({ L: [20], R: [10, 5] })
  })
  test('a weight changed some other way lays the plates out from the weight again', () => {
    const set = { w: 59, pl: { L: [20], R: [20] } }
    expect(platesOfSet(set, 'pairs', 9, INV)).toEqual({ L: [20, 5], R: [20, 5] })
  })
  test('an old set with no plates gets them from its weight', () => {
    expect(platesOfSet({ w: 70 }, 'pairs', 0, INV)).toEqual({ L: [20, 10, 5], R: [20, 10, 5] })
    expect(platesOfSet({ w: 9 }, 'pairs', 9, INV)).toEqual({ L: [], R: [] })
  })
  test('only per-side loading has sides', () => {
    expect(platesOfSet({ w: 50 }, 'none', 0, INV)).toBe(null)
    expect(platesOfSet({ w: 50 }, 'single', 0, INV)).toBe(null)
  })
})

describe('putting plates on a set', () => {
  test('the weight is the bar plus both sides, heaviest plates nearest the middle', () => {
    expect(withSetPlates({ w: 0, r: 8 }, { L: [5, 20], R: [20, 5] }, 9)).toEqual({ w: 59, r: 8, pl: { L: [20, 5], R: [20, 5] } })
  })
  test('fractions add up without float noise', () => {
    expect(withSetPlates({ w: 0 }, { L: [2.5, 1.25], R: [1.25] }, 0).w).toBe(5)
  })
  test('junk is dropped', () => {
    expect(withSetPlates({ w: 0 }, { L: [20, -5, 'x', 0], R: null }, 10)).toEqual({ w: 30, pl: { L: [20], R: [] } })
  })
})
