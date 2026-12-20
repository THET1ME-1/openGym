// Fork: the named tabs at the top of a workout (mockup "Ряд упражнений", idea A) show "1 из 3".
import { describe, it, expect } from 'vitest'
import { unitSetCount } from './exercise-chips.js'

describe('unitSetCount', () => {
  it('counts the work sets of one exercise, a skipped warm-up left out', () => {
    const entries = [{ sets: [{ warmup: true }, { done: true }, {}, {}] }]
    expect(unitSetCount(entries, [0])).toEqual({ done: 1, total: 3 })
  })
  it('adds the members of a superset together', () => {
    const entries = [{ sets: [{ done: true }, { done: true }] }, { sets: [{ done: true }, {}] }]
    expect(unitSetCount(entries, [0, 1])).toEqual({ done: 3, total: 4 })
  })
  it('an exercise with no rows yet has nothing to count', () => {
    expect(unitSetCount([{}], [0])).toEqual({ done: 0, total: 0 })
  })
})
