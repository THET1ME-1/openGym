// The week of a program on dates (fork change, see lib/cycle-core.js for the stored shape): the
// default a program gets before it has one, and every change Plan's dial makes. Changes take the
// draft `s` of an update(); they always write the whole week of that program, normalised first.

import { WEEK, addDays, circleOf, slotOf, slotDate, cycleIdsOn, daysBetween, weekOf } from './cycle-core.js'
import { programsOf } from './programs.js'
import { stopPass, scheduleModeOf } from './rotation.js'
import { queueOf } from './queue.js'

export { WEEK, addDays, slotOf, slotDate, cycleIdsOn, daysBetween, weekOf }

/**
 * The week of program `id`, the same one Home, the reminders and the server read
 * (lib/cycle-core.js circleOf: a week saved some other way read as a week, a day added to the
 * program on the first free day). `today` places an older circle of another length on dates.
 */
export function cycleOf(S, id, today) {
  return circleOf(S, id, today)
}

// The draft's week for `id`, written from cycleOf on first touch
function edit(s, id, today) {
  if (!s.cycles || typeof s.cycles !== 'object') s.cycles = {}
  s.cycles[id] = cycleOf(s, id, today)
  return s.cycles[id]
}

/** Writes the week of `id` back as a week if it was saved another way; true when it changed. */
export function settleCycle(s, id, today) {
  const was = s.cycles?.[id]
  if (!was) return false
  const now = cycleOf(s, id, today)
  if (JSON.stringify(was) === JSON.stringify(now)) return false
  s.cycles[id] = now
  return true
}

/** Day number `index` of the week onto day `at`; a day already there takes its place. */
export function moveCycleDay(s, id, index, at, today) {
  const c = edit(s, id, today)
  const day = c.days[index]
  if (!day) return
  const to = ((at % WEEK) + WEEK) % WEEK
  const other = c.days.find((d, i) => i !== index && d.at === to)
  if (other) other.at = day.at
  day.at = to
}

/** 'even' spreads the days over the week from the first, 'row' day after day, 'earlier'/'later' shift all by one. */
export function arrangeCycle(s, id, kind, today) {
  const c = edit(s, id, today)
  const n = c.days.length
  if (!n) return
  const order = [...c.days].sort((a, b) => a.at - b.at)
  const first = order[0].at
  if (kind === 'even') order.forEach((d, i) => { d.at = (first + Math.floor(i * WEEK / n)) % WEEK })
  if (kind === 'row') order.forEach((d, i) => { d.at = (first + i) % WEEK })
  if (kind === 'earlier' || kind === 'later') {
    const step = kind === 'later' ? 1 : -1
    c.days.forEach(d => { d.at = (d.at + step + WEEK) % WEEK })
  }
}

/** Runs program `id` on its week: the loop of the program before stops, its order is kept. */
export function activateCycle(s, id, today) {
  if (!Array.isArray(s.programs)) s.programs = programsOf(s).map(p => ({ id: p.id, name: p.name, emoji: p.emoji, days: [...p.days] }))
  edit(s, id, today)
  stopPass(s, today)
  s.activeProgramId = id
  s.scheduleMode = 'cycle'
}

/**
 * Fork: the active program onto the circle of its dates, when it still runs as the app's own
 * rotation (a program started before Plan became the week). Plan draws that week; Home and the
 * reminders now follow it. A coach's queue (no `rotationId`) is the coach's and stays. True when
 * it moved.
 */
export function programOnDates(s, today) {
  const id = s?.activeProgramId
  if (!id || !programsOf(s).some(p => p.id === id)) return false
  if (scheduleModeOf(s) !== 'rotation') return false
  const q = queueOf(s)
  if (q && !q.rotationId) return false
  activateCycle(s, id, today)
  return true
}
