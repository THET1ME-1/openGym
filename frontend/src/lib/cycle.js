// The circle of a program (fork change, see lib/cycle-core.js for the stored shape): the default
// a program gets before it has one, and every change Plan's dial makes. Changes take the draft
// `s` of an update(); they always write the whole circle of that program, normalised first.

import { MIN_LENGTH, MAX_LENGTH, addDays, circleOf, slotOf, slotDate, cycleIdsOn, daysBetween } from './cycle-core.js'
import { programsOf } from './programs.js'
import { stopPass } from './rotation.js'

export { MIN_LENGTH, MAX_LENGTH, slotOf, slotDate, cycleIdsOn, daysBetween }


/**
 * The circle of program `id`, the same one Home, the reminders and the server read
 * (lib/cycle-core.js circleOf: a day added to the program takes the first free day).
 */
export function cycleOf(S, id) {
  return circleOf(S, id)
}

// The draft's circle for `id`, created from cycleOf on first touch
function edit(s, id, today) {
  if (!s.cycles || typeof s.cycles !== 'object') s.cycles = {}
  s.cycles[id] = cycleOf(s, id, today)
  return s.cycles[id]
}

/** Day number `index` of the circle onto day `at`; a day already there takes its place. */
export function moveCycleDay(s, id, index, at, today) {
  const c = edit(s, id, today)
  const day = c.days[index]
  if (!day) return
  const to = ((at % c.length) + c.length) % c.length
  const other = c.days.find((d, i) => i !== index && d.at === to)
  if (other) other.at = day.at
  day.at = to
}

/** 'even' spreads the days over the round from the first, 'row' day after day, 'earlier'/'later' shift all by one. */
export function arrangeCycle(s, id, kind, today) {
  const c = edit(s, id, today)
  const n = c.days.length
  if (!n) return
  const order = [...c.days].sort((a, b) => a.at - b.at)
  const first = order[0].at
  if (kind === 'even') order.forEach((d, i) => { d.at = (first + Math.floor(i * c.length / n)) % c.length })
  if (kind === 'row') order.forEach((d, i) => { d.at = (first + i) % c.length })
  if (kind === 'earlier' || kind === 'later') {
    const step = kind === 'later' ? 1 : -1
    c.days.forEach(d => { d.at = (d.at + step + c.length) % c.length })
  }
}

/**
 * A new length for the circle of `id`, 3..28 and never fewer than the days in it. The dates already set stay put: this round keeps the day
 * it started on and every workout keeps its day of it, so only the next round starts sooner or
 * later. A day past the end of a shorter round takes the last free day before the end.
 */
export function setCycleLength(s, id, length, today) {
  const c = edit(s, id, today)
  const n = Math.max(MIN_LENGTH, c.days.length, Math.min(MAX_LENGTH, Math.round(length) || MIN_LENGTH))
  if (n === c.length) return
  c.start = slotDate(c, 0, today)
  const used = new Set(c.days.filter(d => d.at < n).map(d => d.at))
  ;[...c.days].filter(d => d.at >= n).sort((a, b) => a.at - b.at).forEach(d => {
    let at = n - 1
    while (used.has(at)) at--
    used.add(at)
    d.at = at
  })
  c.length = n
}

/** Runs program `id` on its circle: the loop of the program before stops, its order is kept. */
export function activateCycle(s, id, today) {
  if (!Array.isArray(s.programs)) s.programs = programsOf(s).map(p => ({ id: p.id, name: p.name, emoji: p.emoji, days: [...p.days] }))
  edit(s, id, today)
  stopPass(s, today)
  s.activeProgramId = id
  s.scheduleMode = 'cycle'
}

/** Starts the round over so its first day falls on today. */
export function restartCycle(s, id, today) {
  const c = edit(s, id, today)
  const first = c.days.length ? Math.min(...c.days.map(d => d.at)) : 0
  c.start = addDays(today, -first)
}
