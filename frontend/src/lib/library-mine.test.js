// The Exercises tab's "Your exercises" block (fork): what you have actually done, newest first.
import { describe, expect, it } from 'vitest'
import { yourExercises } from './library-mine.js'

const set = (extra = {}) => ({ w: 50, r: 10, done: true, ...extra })
const workout = (d, ...entries) => ({ d, start: new Date(d + 'T18:00:00').getTime(), entries })
const entry = (id, sets = [set()]) => ({ id, sets })

describe('yourExercises', () => {
  it('lists every exercise you logged, the most recent first, with its day and session count', () => {
    const S = { workouts: [
      workout('2026-10-01', entry('0025'), entry('0294')),
      workout('2026-10-05', entry('0025')),
      workout('2026-10-03', entry('0652')),
    ] }
    expect(yourExercises(S)).toEqual([
      { id: '0025', last: '2026-10-05', n: 2 },
      { id: '0652', last: '2026-10-03', n: 1 },
      { id: '0294', last: '2026-10-01', n: 1 },
    ])
  })

  it('breaks a tie on the same day by how often you did it', () => {
    const S = { workouts: [
      workout('2026-09-01', entry('0294')),
      workout('2026-10-05', entry('0025'), entry('0294')),
    ] }
    expect(yourExercises(S).map(x => x.id)).toEqual(['0294', '0025'])
  })

  it('counts an exercise once per workout and skips one with nothing done or only a warm-up', () => {
    const S = { workouts: [
      workout('2026-10-01', entry('0025'), entry('0025')),
      workout('2026-10-02', entry('0294', [set({ done: false })])),
      workout('2026-10-03', entry('0652', [set({ phase: 'warmup' })])),
    ] }
    expect(yourExercises(S)).toEqual([{ id: '0025', last: '2026-10-01', n: 1 }])
  })

  it('reads a profile without workouts as none', () => {
    expect(yourExercises({})).toEqual([])
  })
})
