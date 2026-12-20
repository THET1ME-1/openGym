// The circle (fork change): a program run by dates instead of by order. Its days sit on the days
// of a round of `length` days that started on `start`, and the round repeats:
//
//   S.cycles = { [programId]: { length: 7, start: 'YYYY-MM-DD', days: [{ id: routineId, at: 0..6 }], from?: 'YYYY-MM-DD' } }
//   (fork 20.12.2026: `from` the day the program was started; `before` and `weeks`, the weeks
//   that are not the week of now, see extrasOf)
//   (written as a week since 19.12.2026; a circle of 3..28 days saved before is read as a week, asWeek)
//   S.scheduleMode = 'cycle'   the active program's circle is the plan (lib/rotation.js scheduleModeOf)
//
// This file is the reading half and imports nothing that could lead back to history.js, which
// asks it what falls on a date (effectiveRoutineIds). Defaults and changes live in lib/cycle.js.

import { isoOf } from './format.js'

export const MIN_LENGTH = 3
export const MAX_LENGTH = 28
const ISO = /^\d{4}-\d{2}-\d{2}$/

const noon = iso => new Date(iso + 'T12:00:00')
export const daysBetween = (a, b) => Math.round((noon(b) - noon(a)) / 864e5)
export const addDays = (iso, n) => { const d = noon(iso); d.setDate(d.getDate() + n); return isoOf(d) }

/** A stored circle made safe, or null: whole numbers in range, a real start date, known days. */
export function cleanCycle(c, routineIds = null) {
  if (!c || typeof c !== 'object') return null
  const length = Number(c.length)
  if (!Number.isInteger(length) || length < MIN_LENGTH || length > MAX_LENGTH) return null
  if (typeof c.start !== 'string' || !ISO.test(c.start)) return null
  if (!Array.isArray(c.days)) return null
  const days = c.days.filter(d => d && typeof d.id === 'string' && Number.isInteger(d.at) && d.at >= 0 && d.at < length
    && (!routineIds || routineIds.includes(d.id)))
  return { length, start: c.start, days: days.map(d => ({ id: d.id, at: d.at })) }
}

/** Which day of the circle a date is, 0..length-1, before the start as well as after it. */
export const slotOf = (c, iso) => ((daysBetween(c.start, iso) % c.length) + c.length) % c.length

/** The date of a day of the circle in the round that holds `today`. */
export function slotDate(c, at, today) {
  const round = Math.floor(daysBetween(c.start, today) / c.length)
  return addDays(c.start, round * c.length + at)
}

// A program's days in order, as the running loop holds them for the active one (lib/programs.js)
export function programDays(S, id) {
  const p = (Array.isArray(S?.programs) ? S.programs : []).find(x => x.id === id)
  const days = id === S?.activeProgramId && Array.isArray(S?.rotation?.sequence) ? S.rotation.sequence : p?.days
  const known = new Set((Array.isArray(S?.routines) ? S.routines : []).map(r => r.id))
  return (Array.isArray(days) ? days : []).filter(d => d === 'rest' || known.has(d))
}

// The circle is always a week (owner, 19.12.2026: a length of its own mixed up "how often it
// repeats" with "how many dates the dial shows"). It starts on a fixed first day of a week, so it
// never moves under the user: Monday 1 January 2024, or Sunday 31 December 2023 for a week that
// starts on Sunday. Day `at` of it is the weekday `at` days after the first day of the week.
export const WEEK = 7
export const epochOf = S => (S?.weekStart === 0 ? '2023-12-31' : '2024-01-01')
const weekStartDay = S => (S?.weekStart === 0 ? 0 : 1)
const offsetOf = (iso, S) => (noon(iso).getDay() - weekStartDay(S) + WEEK) % WEEK

/**
 * A saved circle as the week it is now. A circle of another length, or one that started mid-week
 * (saved before 19.12.2026), keeps each workout on the weekday of its date in the round that
 * holds `ref`; two that land on one weekday go to the next free one.
 */
export function asWeek(c, S, ref = isoOf(new Date())) {
  const start = epochOf(S)
  if (c.length === WEEK && ((daysBetween(start, c.start) % WEEK) + WEEK) % WEEK === 0) return { length: WEEK, start, days: c.days }
  const used = new Set(), days = []
  for (const d of [...c.days].sort((a, b) => a.at - b.at)) {
    let at = offsetOf(slotDate(c, d.at, ref), S)
    for (let k = 0; k < WEEK && used.has(at); k++) at = (at + 1) % WEEK
    used.add(at)
    days.push({ id: d.id, at })
  }
  return { length: WEEK, start, days }
}

/**
 * The week a program has before anything is saved: an order with rest days in it that fits a week
 * is the week already, day after day from its first day; otherwise each day on the weekday the
 * fixed week gives it, or spread over the week from its first day.
 */
export function defaultCycle(S, days) {
  const start = epochOf(S)
  if (days.includes('rest') && days.length <= WEEK) {
    return { length: WEEK, start, days: days.map((id, at) => ({ id, at })).filter(d => d.id !== 'rest') }
  }
  const ids = days.filter(d => d !== 'rest')
  const ws = weekStartDay(S)
  const onWeek = id => Object.entries(S?.week || {}).find(([, v]) => [].concat(v || []).includes(id))?.[0]
  const fromWeek = ids.map(onWeek)
  if (ids.length && fromWeek.every(w => w != null) && new Set(fromWeek).size === ids.length) {
    return { length: WEEK, start, days: ids.map((id, i) => ({ id, at: (+fromWeek[i] - ws + WEEK) % WEEK })) }
  }
  return { length: WEEK, start, days: ids.map((id, i) => ({ id, at: Math.floor(i * WEEK / Math.max(1, ids.length)) % WEEK })) }
}

/**
 * A saved week kept in step with the program's days: a day taken out of the program leaves it, a
 * day added (made without any weekday) takes the first free day of the week, and with every day
 * taken it shares the one with the fewest.
 */
export function followProgram(c, days, lo = 0) {
  const left = days.filter(d => d !== 'rest')
  // Fork: with `lo` (this week, today's day of it) the days before it are as they went: they stay,
  // a day taken out of the program as well, and a day added goes on a day from `lo` on
  const kept = c.days.filter(d => { const i = left.indexOf(d.id); if (i >= 0) left.splice(i, 1); return i >= 0 || d.at < lo })
  const count = Array(WEEK).fill(0)
  kept.forEach(d => { count[d.at]++ })
  const open = count.slice(lo)
  for (const id of left) {
    let k = open.indexOf(0)
    if (k < 0) k = open.indexOf(Math.min(...open))
    open[k]++
    kept.push({ id, at: lo + k })
  }
  return { length: WEEK, start: c.start, days: kept.map(d => ({ id: d.id, at: d.at })) }
}

/**
 * The first day of the week program `id` was started in (fork, owner 20.12.2026), or null. The
 * week repeats back into the past as well, but nothing before this day was ever due.
 */
export const fromOf = (S, id) => {
  const from = S?.cycles?.[id]?.from
  return typeof from === 'string' && ISO.test(from) ? from : null
}

// The earlier stretches a program ran (fork, 20.12.2026): [{ from, to }], `to` the day it stopped
const runsOf = saved => (Array.isArray(saved?.runs) ? saved.runs : [])
  .filter(r => r && typeof r.from === 'string' && ISO.test(r.from) && typeof r.to === 'string' && ISO.test(r.to) && r.from < r.to)
  .map(r => ({ from: r.from, to: r.to }))
  .sort((a, b) => a.from.localeCompare(b.from))

// Days of one week as stored: known routines on a day of the week, or null when not a list
const cleanDays = (days, routineIds) => (Array.isArray(days)
  ? days.filter(d => d && typeof d.id === 'string' && Number.isInteger(d.at) && d.at >= 0 && d.at < WEEK && (!routineIds || routineIds.includes(d.id)))
    .map(d => ({ id: d.id, at: d.at }))
  : null)

/**
 * The weeks of a program that are not its week of now (fork, owner 20.12.2026: a change to the
 * week never rewrites the weeks already past, and can be for one week only):
 *   before: [{ until, days }]  the days of every week starting before `until` (a first day of a
 *                              week), oldest first; the weeks from the last `until` on are `days`
 *   weeks:  { [first day]: days }  one week of its own
 */
function extrasOf(saved, routineIds) {
  const out = {}
  const before = (Array.isArray(saved?.before) ? saved.before : [])
    .filter(b => b && typeof b.until === 'string' && ISO.test(b.until) && Array.isArray(b.days))
    .map(b => ({ until: b.until, days: cleanDays(b.days, routineIds) }))
    .sort((a, b) => a.until.localeCompare(b.until))
  if (before.length) out.before = before
  const weeks = saved?.weeks && typeof saved.weeks === 'object' ? Object.keys(saved.weeks).filter(k => ISO.test(k) && Array.isArray(saved.weeks[k])).sort() : []
  if (weeks.length) out.weeks = Object.fromEntries(weeks.map(k => [k, cleanDays(saved.weeks[k], routineIds)]))
  return out
}

/** The days of the week starting on `first` (a first day of a week): its own, an earlier week's, or now's. */
export function weekDays(c, first) {
  if (c.weeks?.[first]) return c.weeks[first]
  const b = (c.before || []).find(x => first < x.until)
  return b ? b.days : c.days
}

/** The first day of the week holding `iso`. */
export const weekStartOf = (c, iso) => addDays(iso, -slotOf(c, iso))

/** Program `id`'s week: the saved one as a week, following its days, or the default. */
export function circleOf(S, id, ref = isoOf(new Date())) {
  const ids = (Array.isArray(S?.routines) ? S.routines : []).map(r => r.id)
  const days = programDays(S, id)
  const stored = S?.cycles?.[id]
  const from = fromOf(S, id)
  const to = typeof stored?.to === 'string' && ISO.test(stored.to) ? stored.to : null
  const runs = runsOf(stored)
  const extras = extrasOf(stored, ids)
  // Fork: the weeks still to come follow the program's days as the week of now does (a day taken
  // out leaves them, a day added takes a free day); this week from today on only; a week already
  // past, or days kept for weeks some of which are past, stay as they went (holdPast keeps those
  // apart before the program's days change)
  const extend = (c, follow) => {
    const out = { ...c }
    if (from) out.from = from
    if (to) out.to = to
    if (runs.length) out.runs = runs
    const now = weekStartOf(c, ref), lo = slotOf(c, ref)
    if (extras.before) {
      out.before = extras.before.map((b, i) => {
        const after = i ? extras.before[i - 1].until : null
        return follow && after && after >= now ? { until: b.until, days: followProgram({ ...c, days: b.days }, days).days } : b
      })
    }
    if (extras.weeks) {
      out.weeks = Object.fromEntries(Object.entries(extras.weeks).map(([k, d]) => [k,
        !follow || k < now ? d : followProgram({ ...c, days: d }, days, k === now ? lo : 0).days]))
    }
    return out
  }
  const raw = cleanCycle(stored, ids)
  if (!raw) return extend(defaultCycle(S, days), false)
  const saved = asWeek(raw, S, ref)
  // A program this copy holds no days for at all (gone, or not synced yet): the week as saved
  const known = (id === S?.activeProgramId && Array.isArray(S?.rotation?.sequence))
    || (Array.isArray(S?.programs) ? S.programs : []).some(p => p?.id === id && Array.isArray(p.days))
  return extend(known ? followProgram(saved, days) : saved, known)
}

const copyDays = days => days.map(d => ({ id: d.id, at: d.at }))

/**
 * Fork (owner, 20.12.2026): called on the draft `s` just before the running program's days change
 * (lib/programs.js setProgramDays). The weeks before this one get days of their own (`before`) and
 * this week its own (`weeks`), so the change reaches only what is still to come: circleOf follows
 * the program's days from today on and leaves those alone. True when it wrote.
 */
export function holdPast(s, id, today) {
  // the program running, or one that ran on dates already past (its days there are read from it)
  const ran = (s?.scheduleMode === 'cycle' && s.activeProgramId === id) || (fromOf(s, id) && (s.cycles[id].to || runsOf(s.cycles[id]).length))
  if (!ran) return false
  const c = circleOf(s, id, today)
  const now = weekStartOf(c, today)
  const before = [...(c.before || [])]
  if (!before.some(b => b.until === now)) {
    before.push({ until: now, days: copyDays(weekDays({ ...c, weeks: null }, addDays(now, -WEEK))) })
    before.sort((a, b) => a.until.localeCompare(b.until))
  }
  const weeks = { ...(c.weeks || {}) }
  if (!weeks[now]) weeks[now] = copyDays(weekDays(c, now))
  if (!s.cycles || typeof s.cycles !== 'object') s.cycles = {}
  s.cycles[id] = { ...c, before, weeks: Object.fromEntries(Object.keys(weeks).sort().map(k => [k, weeks[k]])) }
  return true
}

/** The running program's circle, or null when no circle runs. */
export function runningCycle(S) {
  if (S?.scheduleMode !== 'cycle' || !S.activeProgramId) return null
  return circleOf(S, S.activeProgramId)
}

const dayOfWorkout = w => (typeof w?.d === 'string' && ISO.test(w.d) ? w.d : Number.isFinite(w?.start) ? isoOf(new Date(w.start)) : null)
const routinesOfWorkout = w => (Array.isArray(w?.routineIds) && w.routineIds.length ? w.routineIds : w?.routineId ? [w.routineId] : [])

/**
 * The week holding `iso` as it went (owner, 19.12.2026): the week of the program is the plan,
 * what was trained is the fact. A date with a workout logged shows that workout, on a day off too
 * (state 'done'; `entry` null). The days of the plan still open take the program's workouts not
 * done yet this week, in the program's order, so a workout done out of order once moves the rest
 * along this week only: day 3 first, then day 1, then day 2. An open day already past is 'missed'
 * and keeps what it was given; the days after it keep their own. `entry` is the index of the plan's
 * day the item sits on. Without `log` (a program shown, not running) the week is the plan as it stands.
 */
export function weekOf(S, c, iso, today = isoOf(new Date()), log = true) {
  const start = addDays(iso, -slotOf(c, iso))
  const week = Array.from({ length: WEEK }, (_, at) => ({ at, iso: addDays(start, at), items: [] }))
  // Fork: the days of this week, which can differ from the week of now (weekDays)
  const entries = weekDays(c, start).map((d, index) => ({ ...d, index })).sort((a, b) => a.at - b.at || a.index - b.index)
  const done = []
  if (log) {
    for (const w of Array.isArray(S?.workouts) ? S.workouts : []) {
      const d = dayOfWorkout(w)
      const at = d ? daysBetween(start, d) : -1
      if (at < 0 || at >= WEEK) continue
      const ids = routinesOfWorkout(w)
      if (!ids.length) week[at].items.push({ id: null, entry: null, state: 'done' })
      ids.forEach(id => { week[at].items.push({ id, entry: null, state: 'done' }); done.push(id) })
    }
  }
  const left = entries.map(e => e.id)
  done.forEach(id => { const i = left.indexOf(id); if (i >= 0) left.splice(i, 1) })
  // Fork: a program puts nothing on the days before it was started, nor from the day it stopped
  const from = log ? c.from : null, to = log ? c.to : null
  let k = 0
  for (const e of entries) {
    const day = week[e.at]
    if ((from && day.iso < from) || (to && day.iso >= to)) continue
    if (day.items.some(x => x.state === 'done') || k >= left.length) continue
    // Fork: a week drawn without the log (a program shown and not running) is its plan as it
    // stands: nothing in it was due, so nothing in it is missed.
    day.items.push({ id: left[k++], entry: e.index, state: log && day.iso < today ? 'missed' : 'plan' })
  }
  return week
}

/** The days the running week puts on `iso` (lib/cycle-core.js weekOf), or null when none runs. */
export function cycleIdsOn(S, iso, today) {
  const c = runningCycle(S)
  if (!c) return null
  // Fork (owner, 20.12.2026: nothing past changes): a date before the running program started
  // reads the program that ran on it, within the days it ran
  const k = c.from && iso < c.from ? ranOn(S, iso, today) : c
  if (!k) return []
  return weekOf(S, k, iso, today)[slotOf(k, iso)].items.map(x => x.id).filter(Boolean)
}

// The week of the program that ran on `iso`, its `from`/`to` that stretch, or null when none did
function ranOn(S, iso, today) {
  for (const id of Object.keys(S?.cycles || {})) {
    const stored = S.cycles[id]
    const stretches = [...runsOf(stored)]
    if (id !== S.activeProgramId && fromOf(S, id) && typeof stored.to === 'string' && stored.from < stored.to) stretches.push({ from: stored.from, to: stored.to })
    const r = stretches.find(x => x.from <= iso && iso < x.to)
    if (r && (Array.isArray(S.programs) ? S.programs : []).some(p => p.id === id)) return { ...circleOf(S, id, today), from: r.from, to: r.to }
  }
  return null
}
