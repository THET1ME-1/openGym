// What Home's month calendar, its day card and the blocks under it read (fork change). Pure
// helpers over S, with `today` passed in so the screen and the tests agree on it.
//
// A day's kind, in the order it is decided:
//   done    a workout is logged on it
//   today   the current day, nothing logged yet (routineIds = what is planned, maybe none)
//   noted   a past day with a note on it (#261): excused, not missed
//   missed  a past day that had a plan and got no workout
//   moved   a planned weekday turned into a rest day (S.dayPlan[iso] = 'rest')
//   rest    a past day with nothing planned
//   plan    a future day with a session planned
//   free    a future day with nothing planned
// `ovr` says the day's plan is an override of the weekday plan (the day sheet moved something
// there), `meas` marks a body check-in ('ruler') or a weigh-in alone ('scale').

import { effectiveRoutineIds, workoutDay, sessionVolume } from './history.js'
import { isoOf, weekStartOf, weekDayOffset, weekOrder, weekKey } from './format.js'
import { pinState, queueRemaining, weekTally } from './queue.js'
import { dayNoteOf } from './day-notes.js'
import { enabledMeasurementFields, measurementEntryHasValues, measurementValue } from './measurements.js'
import { routineColor } from './day-colors.js'
import { cycleIdsOn } from './cycle-core.js'

const list = v => (Array.isArray(v) ? v : [])
const idsOf = w => (Array.isArray(w.routineIds) ? w.routineIds : w.routineId ? [w.routineId] : [])
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoOf(d) }
const round1 = n => Math.round(n * 10) / 10

export function dayState(S, iso, today) {
  const workouts = list(S.workouts).filter(w => workoutDay(w) === iso)
  const planned = effectiveRoutineIds(S, iso, today)
  const ov = S.dayPlan?.[iso]
  const ovr = ov !== undefined && ov !== 'rest' && pinState(S, ov) !== 'done'
  const note = dayNoteOf(S, iso)
  const checkIn = list(S.measurements).some(e => e?.d === iso && measurementEntryHasValues(e))
  const weighIn = list(S.bodyweight).some(b => b?.d === iso)
  const meas = checkIn ? 'ruler' : weighIn ? 'scale' : null
  const weekday = new Date(iso + 'T12:00:00').getDay()
  // What the plan itself puts on the day, before a reschedule: the circle of dates when one runs
  const weekdayPlan = (!S.queue && cycleIdsOn(S, iso)) || [].concat(S.week?.[weekday] || []).filter(id => list(S.routines).some(r => r.id === id))

  let kind
  if (workouts.length) kind = 'done'
  else if (iso === today) kind = 'today'
  else if (ov === 'rest' && weekdayPlan.length) kind = 'moved'
  else if (iso < today) kind = note ? 'noted' : planned.length ? 'missed' : 'rest'
  else kind = planned.length ? 'plan' : 'free'

  const routineIds = workouts.length ? [...new Set(workouts.flatMap(idsOf))] : planned
  return { iso, day: +iso.slice(8), kind, routineIds, workouts, meas, note, ovr }
}

export function monthGrid(S, year, month, today) {
  const ws = weekStartOf(S)
  const offset = weekDayOffset(new Date(year, month, 1).getDay(), ws)
  const days = new Date(year, month + 1, 0).getDate()
  const rows = Math.ceil((offset + days) / 7)
  const cells = Array.from({ length: rows * 7 }, (_, i) => {
    const day = i - offset + 1
    return day < 1 || day > days ? null : dayState(S, isoOf(new Date(year, month, day, 12)), today)
  })
  return { year, month, rows, offset, cells, order: weekOrder(ws) }
}

// The header's week: one pip per planned session, the done ones filled in their day's colour
export function weekPips(S, today) {
  const ws = weekStartOf(S)
  const week = weekKey(today, ws)
  const { done, planned } = weekTally(S, today)
  const trained = list(S.workouts).filter(w => weekKey(w.d, ws) === week)
    .sort((a, b) => String(a.d).localeCompare(String(b.d)) || (a.start || 0) - (b.start || 0))
  const filled = trained.map(w => ({ done: true, color: idsOf(w)[0] ? routineColor(S, idsOf(w)[0]) : null }))

  // Open pips take the colours of what is still to come this week
  const ahead = []
  for (let iso = today; weekKey(iso, ws) === week; iso = addDays(iso, 1)) {
    const st = dayState(S, iso, today)
    if (st.kind === 'today' || st.kind === 'plan') ahead.push(...st.routineIds)
  }
  for (const id of queueRemaining(S)) if (!ahead.includes(id)) ahead.push(id)
  const open = Math.max(0, planned - done)
  const rest = Array.from({ length: open }, (_, i) => ({ done: false, color: ahead[i] ? routineColor(S, ahead[i]) : null }))
  return { done, planned, items: [...filled, ...rest] }
}

// The latest weigh-in and how far it moved from the last one at least a week older
export function weightChange(S) {
  const entries = list(S.bodyweight).filter(b => b && typeof b.d === 'string' && Number.isFinite(+b.w))
    .sort((a, b) => a.d.localeCompare(b.d))
  if (!entries.length) return null
  const last = entries[entries.length - 1]
  const before = addDays(last.d, -7)
  const ref = [...entries].reverse().find(b => b.d <= before)
  return { w: +last.w, d: last.d, delta: ref ? round1(last.w - ref.w) : null }
}

export function recentWorkouts(S, n = 4) {
  return list(S.workouts).filter(w => workoutDay(w))
    .sort((a, b) => workoutDay(b).localeCompare(workoutDay(a)) || (b.start || 0) - (a.start || 0))
    .slice(0, n)
    .map(w => ({ w, iso: workoutDay(w), routineId: idsOf(w)[0] || null, volume: sessionVolume(w, S), ms: Math.max(0, (w.end || w.start || 0) - (w.start || 0)) }))
}

// The last body check-in: each enabled field it has, with the change since the reading before
export function latestMeasurements(S) {
  const entries = list(S.measurements).filter(e => e && measurementEntryHasValues(e))
    .sort((a, b) => String(a.d).localeCompare(String(b.d)))
  if (!entries.length) return null
  const last = entries[entries.length - 1]
  const rows = enabledMeasurementFields(S).map(field => {
    const value = measurementValue(last, field.key)
    if (value == null) return null
    const prevEntry = [...entries.slice(0, -1)].reverse().find(e => measurementValue(e, field.key) != null)
    const prev = prevEntry ? measurementValue(prevEntry, field.key) : null
    return { key: field.key, label: field.label, field, value, delta: prev == null ? null : round1(value - prev) }
  }).filter(Boolean)
  return { d: last.d, rows }
}

// The day card's line of exercises: the first few names as the catalogue writes them, the English
// original in brackets dropped (the card has room for one language), the first letter a capital
// The name without the English the catalogue appends in brackets (i18n-core exerciseNameFor).
// The English can hold brackets of its own, "(cable pushdown (with rope attachment))", so the
// last bracket is matched back to its opening one instead of the first "(" before it.
function dropEnglish(name) {
  const s = name.trim().replace(/\u2069$/, '')
  if (!s.endsWith(')')) return name
  let depth = 0
  for (let i = s.length - 1; i >= 0; i--) {
    if (s[i] === ')') depth++
    else if (s[i] === '(' && --depth === 0) return s.slice(0, i).replace(/\u2068$/, '').trim() || name
  }
  return name
}

export function exerciseSummary(names, max = 3) {
  const clean = names.filter(Boolean).map(dropEnglish)
  const head = clean.slice(0, max).join(', ')
  return { head: head.charAt(0).toUpperCase() + head.slice(1), more: Math.max(0, clean.length - max) }
}
