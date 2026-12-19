// The circle (fork change): a program run by dates instead of by order. Its days sit on the days
// of a round of `length` days that started on `start`, and the round repeats:
//
//   S.cycles = { [programId]: { length: 3..28, start: 'YYYY-MM-DD', days: [{ id: routineId, at: 0..length-1 }] } }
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

// The default circle starts on a fixed first day of a week, so it never moves under the user:
// Monday 1 January 2024, or Sunday 31 December 2023 for a week that starts on Sunday
const epochOf = S => (S?.weekStart === 0 ? '2023-12-31' : '2024-01-01')

/**
 * The circle a program has before anything is saved: an order with rest days in it is a round
 * already, one day per entry; otherwise a week, each day on the weekday the fixed week gives it,
 * or spread from the first day of the week.
 */
export function defaultCycle(S, days) {
  const start = epochOf(S)
  if (days.includes('rest') && days.length >= MIN_LENGTH && days.length <= MAX_LENGTH) {
    return { length: days.length, start, days: days.map((id, at) => ({ id, at })).filter(d => d.id !== 'rest') }
  }
  const ids = days.filter(d => d !== 'rest')
  const length = Math.max(7, Math.min(MAX_LENGTH, ids.length))
  const ws = S?.weekStart === 0 ? 0 : 1
  const onWeek = id => Object.entries(S?.week || {}).find(([, v]) => [].concat(v || []).includes(id))?.[0]
  const fromWeek = ids.map(onWeek)
  if (length === 7 && ids.length && fromWeek.every(w => w != null) && new Set(fromWeek).size === ids.length) {
    return { length, start, days: ids.map((id, i) => ({ id, at: (+fromWeek[i] - ws + 7) % 7 })) }
  }
  return { length, start, days: ids.map((id, i) => ({ id, at: Math.floor(i * length / Math.max(1, ids.length)) % length })) }
}

/** The running program's circle (saved or default), or null when no circle runs. */
export function runningCycle(S) {
  if (S?.scheduleMode !== 'cycle' || !S.activeProgramId) return null
  const ids = (Array.isArray(S.routines) ? S.routines : []).map(r => r.id)
  return cleanCycle(S.cycles?.[S.activeProgramId], ids) || defaultCycle(S, programDays(S, S.activeProgramId))
}

/** The days the running circle puts on `iso`, or null when no circle runs. */
export function cycleIdsOn(S, iso) {
  const c = runningCycle(S)
  if (!c) return null
  const at = slotOf(c, iso)
  return c.days.filter(d => d.at === at).map(d => d.id)
}
