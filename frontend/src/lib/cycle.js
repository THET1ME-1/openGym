// The week of a program on dates (fork change, see lib/cycle-core.js for the stored shape): the
// default a program gets before it has one, and every change Plan's dial makes. Changes take the
// draft `s` of an update(); they always write the whole week of that program, normalised first.

import { WEEK, addDays, circleOf, slotOf, slotDate, cycleIdsOn, daysBetween, weekOf, weekDays, weekStartOf, defaultCycle } from './cycle-core.js'
import { programsOf } from './programs.js'
import { uid } from './format.js'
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

const copyDays = days => days.map(d => ({ id: d.id, at: d.at }))
const sameDays = (a, b) => JSON.stringify(a) === JSON.stringify(b)

// Day `index` onto day `at`, a day already there takes its place. Days before `lo` (the days of
// this week already past) neither move nor take a day. The days, changed, or null for no change.
function movedDays(days, index, at, lo = 0) {
  const out = copyDays(days)
  const day = out[index]
  const to = ((at % WEEK) + WEEK) % WEEK
  if (!day || day.at < lo || to < lo || day.at === to) return null
  const other = out.find((d, i) => i !== index && d.at === to)
  if (other) other.at = day.at
  day.at = to
  return out
}

// 'even' spreads the days over the week from the first, 'row' day after day, 'earlier'/'later'
// shift all by one, round the week. With `lo`, only the days from `lo` on, within those days.
function arrangedDays(days, kind, lo = 0) {
  const out = copyDays(days)
  const span = WEEK - lo
  const open = out.filter(d => d.at >= lo)
  const n = open.length
  if (!n) return null
  const order = [...open].sort((a, b) => a.at - b.at)
  const first = order[0].at - lo
  if (kind === 'even') order.forEach((d, i) => { d.at = lo + (first + Math.floor(i * span / n)) % span })
  if (kind === 'row') order.forEach((d, i) => { d.at = lo + (first + i) % span })
  if (kind === 'earlier' || kind === 'later') {
    const step = kind === 'later' ? 1 : -1
    open.forEach(d => { d.at = lo + ((d.at - lo + step + span) % span) })
  }
  return sameDays(out, days) ? null : out
}

/**
 * Fork (owner, 20.12.2026): a change to the week of the date `week`, for `scope` 'week' (that week
 * only) or 'on' (that week and every one after it). The weeks before it keep their days
 * (`before`), and so do the days of this week already past: a week already over is not changed.
 * `change(days, lo)` gives the changed days of a week, days before `lo` kept, or null.
 */
function changeWeek(s, id, { week, today, scope }, change, strict = false) {
  const now = cycleOf(s, id, today)
  const first = weekStartOf(now, week), thisWeek = weekStartOf(now, today)
  if (first < thisWeek) return false
  const lo = first === thisWeek ? slotOf(now, today) : 0
  const base = weekDays(now, first)
  const one = change(base, lo)
  // A day moved from or onto a day already past is no change at all (`strict`); a week with no
  // day left to arrange keeps its days, the weeks after it still change
  if (strict && !one) return false
  if (scope === 'week') {
    if (!one) return false
    const c = edit(s, id, today)
    c.weeks = { ...(c.weeks || {}), [first]: one }
    return true
  }
  const all = change(base, 0) || (one ? copyDays(base) : null)
  if (!all) return false
  const mine = one || copyDays(base)
  const c = edit(s, id, today)
  // The weeks before `first` keep what they had: the earlier weeks up to it, the week before it
  // for the weeks between
  const before = (c.before || []).filter(b => b.until <= first)
  const prev = weekDays({ ...c, weeks: null }, addDays(first, -WEEK))
  if (!before.length || before[before.length - 1].until < first) {
    if (before.length && sameDays(before[before.length - 1].days, prev)) before[before.length - 1].until = first
    else before.push({ until: first, days: copyDays(prev) })
  }
  c.before = before
  c.days = all
  const weeks = Object.fromEntries(Object.entries(c.weeks || {}).filter(([k]) => k < first))
  // This week's days already past stay as they went, the change runs on from today
  if (lo > 0 && !sameDays(mine, all)) weeks[first] = mine
  if (Object.keys(weeks).length) c.weeks = weeks
  else delete c.weeks
  return true
}

/**
 * Day number `index` of the week onto day `at`; a day already there takes its place. With `opts`
 * ({ week, today, scope }, fork) the change is for the weeks `scope` says, the past kept; without
 * it, for the week as a whole (a program not running).
 */
export function moveCycleDay(s, id, index, at, today, opts) {
  if (opts) return changeWeek(s, id, opts, (days, lo) => movedDays(days, index, at, lo), true)
  const c = edit(s, id, today)
  const days = movedDays(c.days, index, at)
  if (days) c.days = days
}

/** 'even' spreads the days over the week from the first, 'row' day after day, 'earlier'/'later' shift all by one. `opts` as in moveCycleDay. */
export function arrangeCycle(s, id, kind, today, opts) {
  if (opts) return changeWeek(s, id, opts, (days, lo) => arrangedDays(days, kind, lo))
  const c = edit(s, id, today)
  const days = arrangedDays(c.days, kind)
  if (days) c.days = days
}

/** Runs program `id` on its week: the loop of the program before stops, its order is kept. */
export function activateCycle(s, id, today) {
  if (!Array.isArray(s.programs)) s.programs = programsOf(s).map(p => ({ id: p.id, name: p.name, emoji: p.emoji, days: [...p.days] }))
  const program = s.programs.find(p => p.id === id)
  if (!program) return
  mendRotation(s, today)
  // Fork (owner, 20.12.2026): a program started counts from that day, the running one keeps its day
  const runs = s.scheduleMode === 'cycle' && s.activeProgramId === id
  // The program left marks the day (`to`): picked again the same day, it goes on where it was
  const was = s.scheduleMode === 'cycle' && s.activeProgramId && !runs ? s.activeProgramId : null
  if (was && programsOf(s).some(p => p.id === was)) edit(s, was, today).to = today
  // Fork (owner, 20.12.2026: "I picked this program, why are the days of the other one here?"):
  // the running program's days are read from the loop (lib/programs.js programsOf). The days the
  // loop holds go back to the program they are of, and the loop takes the new program's days.
  if (s.activeProgramId !== id) {
    const prev = s.programs.find(p => p.id === s.activeProgramId)
    const known = new Set((s.routines || []).map(r => r.id))
    if (prev && Array.isArray(s.rotation?.sequence)) prev.days = s.rotation.sequence.filter(d => d === 'rest' || known.has(d))
    s.rotation = { id: uid(), sequence: [...program.days], label: program.name }
  }
  const c = edit(s, id, today)
  const back = !runs && c.from && c.to === today
  if (!runs && !back) {
    // the stretch it ran before is kept: its dates read this program (cycle-core.js cycleIdsOn)
    if (c.from && c.to && c.from < c.to) c.runs = [...(c.runs || []), { from: c.from, to: c.to }]
    c.from = today
  }
  delete c.to
  stopPass(s, today)
  s.activeProgramId = id
  s.scheduleMode = 'cycle'
}

/**
 * Fork: up to 1.5.7 a program started from Plan left the loop with the days of the program before,
 * so it ran on those days and its own looked "outside programs". The loop goes back to the
 * program whose days it holds (the one with exactly those days, or the one it is named for) and
 * the running program gets its own; a week written from the other program's days is laid out
 * again from its own, its start day kept. True when it mended.
 */
export function mendRotation(s, today) {
  const seq = s?.rotation?.sequence
  if (s?.scheduleMode !== 'cycle' || !Array.isArray(seq) || !Array.isArray(s.programs)) return false
  const active = s.programs.find(p => p.id === s.activeProgramId)
  if (!active || !Array.isArray(active.days)) return false
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i])
  if (same(active.days, seq)) return false
  const others = s.programs.filter(p => p.id !== active.id && Array.isArray(p.days))
  const owner = others.find(p => same(p.days, seq))
    || (s.rotation.label && s.rotation.label !== active.name ? others.find(p => p.name === s.rotation.label) : null)
  if (!owner) return false
  owner.days = [...seq]
  s.rotation = { id: uid(), sequence: [...active.days], label: active.name }
  const c = s.cycles?.[active.id]
  if (c && Array.isArray(c.days) && c.days.some(d => !active.days.includes(d.id))) {
    s.cycles[active.id] = { ...c, days: defaultCycle(s, active.days).days }
    settleCycle(s, active.id, today)
  }
  return true
}

/**
 * Fork: a program already on dates when the start day came in (20.12.2026) counts from the first
 * day of this week: its week went onto dates on 19.12.2026, nothing was due on a date before.
 * True when it wrote one.
 */
export function datePrograms(s, today) {
  const id = s?.activeProgramId
  if (!id || s.scheduleMode !== 'cycle' || s.cycles?.[id]?.from) return false
  const c = edit(s, id, today)
  c.from = addDays(today, -slotOf(c, today))
  return true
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
