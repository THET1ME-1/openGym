// The Exercises tab's "Your exercises" block (fork redesign): every exercise you have logged,
// the most recent first, with the day you last did it and in how many workouts. A tie on the same
// day goes to the one you do more often. An entry counts only with a finished working set: a
// skipped exercise or a warm-up alone is not "done".
import { workoutDay } from './history.js'
import { isWarmupRow } from './workout-model.js'

const didWork = entry => (entry?.sets || []).some(s => s?.done && !isWarmupRow(s))

export function yourExercises(S) {
  const byId = new Map()
  for (const w of S?.workouts || []) {
    const day = workoutDay(w)
    if (!day) continue
    const seen = new Set()
    for (const e of w.entries || []) {
      if (!e?.id || seen.has(e.id) || !didWork(e)) continue
      seen.add(e.id)
      const cur = byId.get(e.id) || { id: e.id, last: day, n: 0 }
      cur.n++
      if (day > cur.last) cur.last = day
      byId.set(e.id, cur)
    }
  }
  return [...byId.values()].sort((a, b) => b.last.localeCompare(a.last) || b.n - a.n)
}
