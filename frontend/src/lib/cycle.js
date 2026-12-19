// The circle of a program (fork change, see lib/cycle-core.js for the stored shape): the default
// a program gets before it has one, and every change Plan's dial makes. Changes take the draft
// `s` of an update(); they always write the whole circle of that program, normalised first.

import { MIN_LENGTH, MAX_LENGTH, addDays, cleanCycle, defaultCycle, slotOf, slotDate, cycleIdsOn, daysBetween } from './cycle-core.js'
import { programsOf } from './programs.js'
import { REST, stopPass } from './rotation.js'

export { MIN_LENGTH, MAX_LENGTH, slotOf, slotDate, cycleIdsOn, daysBetween }

const programOf = (S, id) => programsOf(S).find(p => p.id === id) || null
const sessionsOf = p => (p?.days || []).filter(d => d !== REST)

/**
 * The circle of program `id`: the saved one, following the program's days (a day taken out
 * leaves, a day added takes the first free day), or the default (lib/cycle-core.js).
 */
export function cycleOf(S, id) {
  const p = programOf(S, id)
  const ids = sessionsOf(p)
  const saved = cleanCycle(S?.cycles?.[id])
  if (!saved) return defaultCycle(S, p?.days || [])
  const left = [...ids]
  const days = saved.days.filter(d => { const i = left.indexOf(d.id); if (i < 0) return false; left.splice(i, 1); return true })
  const taken = new Set(days.map(d => d.at))
  for (const dayId of left) {
    let at = 0
    while (taken.has(at) && at < saved.length) at++
    if (at >= saved.length) at = 0
    taken.add(at)
    days.push({ id: dayId, at })
  }
  return { length: Math.max(saved.length, days.length, MIN_LENGTH), start: saved.start, days }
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

/** A round of `length` days (3..28, never fewer than the days in it): the days keep their place on the dial. */
export function setCycleLength(s, id, length, today) {
  const c = edit(s, id, today)
  const n = Math.max(MIN_LENGTH, c.days.length, Math.min(MAX_LENGTH, Math.round(length) || MIN_LENGTH))
  if (n === c.length) return
  const used = new Set()
  ;[...c.days].sort((a, b) => a.at - b.at).forEach(d => {
    let at = Math.round(d.at * n / c.length) % n
    while (used.has(at)) at = (at + 1) % n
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
