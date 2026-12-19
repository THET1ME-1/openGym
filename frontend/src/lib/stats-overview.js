// What the Stats screen counts (fork redesign): workouts per week, month and year, all-time
// totals worth being proud of, what each workout trained, records, how the main lifts grew and
// the habits behind them. Pure helpers over S; `today` is passed in so the screen and the tests
// agree on it.

import { loadOfWorkouts, MUSCLES } from './muscles.js'
import { bestSetOf } from './onerm.js'
import { workoutDay, workoutDuration } from './history.js'
import { isoOf, weekKey, weekStartOf, weekDayOffset, MONDAY } from './format.js'
import { DAY_PALETTE } from './day-colors.js'
import { isCardio } from './exercises.js'

const list = v => (Array.isArray(v) ? v : [])
const day = iso => new Date(iso + 'T12:00:00')
const addDays = (iso, n) => { const d = day(iso); d.setDate(d.getDate() + n); return isoOf(d) }

// The workouts with a day, oldest first
function dated(S) {
  return list(S?.workouts).map(w => ({ w, d: workoutDay(w) })).filter(x => x.d)
    .sort((a, b) => a.d.localeCompare(b.d) || (a.w.start || 0) - (b.w.start || 0))
}

/* ---------- what a workout trained ---------- */

const LEGS = new Set(['gluteal', 'quadriceps', 'hamstring', 'adductors', 'calves'])
// The kinds, with the day palette's colours (lib/day-colors.js): a bead on Stats wears its kind
export const WORKOUT_TYPES = {
  upper: { label: 'Upper body', color: DAY_PALETTE[0] },
  legs: { label: 'Legs', color: DAY_PALETTE[1] },
  full: { label: 'Full body', color: DAY_PALETTE[2] },
  cardio: { label: 'Cardio', color: DAY_PALETTE[3] },
  other: { label: 'Other', color: DAY_PALETTE[7] },
}

/** 'upper' | 'legs' | 'full' | 'cardio' | 'other', by the share of the sets that went to the legs. */
export function workoutType(w) {
  const entries = list(w?.entries).filter(e => list(e?.sets).some(s => s?.done))
  if (entries.length && entries.every(e => isCardio(e.id))) return 'cardio'
  const load = loadOfWorkouts([w])
  let all = 0, legs = 0
  for (const m of MUSCLES) { const v = load[m] || 0; all += v; if (LEGS.has(m)) legs += v }
  if (all < 2) return all > 0 ? 'upper' : 'other'
  const share = legs / all
  return share >= 0.6 ? 'legs' : share <= 0.15 ? 'upper' : 'full'
}

/* ---------- periods ---------- */

/** A period's key: the first day of its week, 'YYYY-MM', or 'YYYY'. */
export function periodKey(k, iso, ws = MONDAY) {
  return k === 'w' ? weekKey(iso, ws) : k === 'm' ? iso.slice(0, 7) : iso.slice(0, 4)
}

/** Every period from the one holding `from` to the one holding `to`. */
export function periodKeys(k, from, to, ws = MONDAY) {
  const out = []
  if (!from || !to || from > to) return out
  if (k === 'y') for (let y = +from.slice(0, 4); y <= +to.slice(0, 4); y++) out.push(String(y))
  if (k === 'm') {
    const d = new Date(+from.slice(0, 4), +from.slice(5, 7) - 1, 1, 12)
    while (isoOf(d).slice(0, 7) <= to.slice(0, 7)) { out.push(isoOf(d).slice(0, 7)); d.setMonth(d.getMonth() + 1) }
  }
  if (k === 'w') for (let s = weekKey(from, ws); s <= to; s = addDays(s, 7)) out.push(s)
  return out
}

/** The period before `p`. */
export function prevPeriod(p) {
  if (p.k === 'w') return { k: 'w', key: addDays(p.key, -7) }
  if (p.k === 'y') return { k: 'y', key: String(+p.key - 1) }
  const d = new Date(+p.key.slice(0, 4), +p.key.slice(5, 7) - 2, 1, 12)
  return { k: 'm', key: isoOf(d).slice(0, 7) }
}

/** { key: workouts } for each period that holds any. */
export function countsBy(workouts, k, ws = MONDAY) {
  const out = {}
  for (const w of list(workouts)) { const d = workoutDay(w); if (d) { const key = periodKey(k, d, ws); out[key] = (out[key] || 0) + 1 } }
  return out
}

const inPeriod = (S, p) => dated(S).filter(x => periodKey(p.k, x.d, weekStartOf(S)) === p.key).map(x => x.w)
const minutesOf = ws => Math.round(ws.reduce((n, w) => n + workoutDuration(w), 0) / 60000)

/* ---------- all time ---------- */

export const MILESTONES = [10, 25, 50, 100, 150, 200, 250, 300, 400, 500, 750, 1000, 1500, 2000]

/**
 * Everything since the first workout: how many, how long, weeks in a row (today's week not
 * trained yet keeps the run going), the best month, the round number before and after the count.
 */
export function overview(S, today) {
  const ws = weekStartOf(S), all = dated(S)
  const count = all.length
  const weeks = new Set(all.map(x => weekKey(x.d, ws)))
  let best = 0, run = 0
  for (const k of periodKeys('w', all[0]?.d, today, ws)) { if (weeks.has(k)) { run++; best = Math.max(best, run) } else run = 0 }
  let cur = 0, k = weekKey(today, ws)
  if (!weeks.has(k)) k = addDays(k, -7)
  while (weeks.has(k)) { cur++; k = addDays(k, -7) }
  const months = countsBy(all.map(x => x.w), 'm', ws)
  const top = Object.entries(months).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]
  const next = MILESTONES.find(m => m > count) ?? Math.ceil((count + 1) / 1000) * 1000
  const prev = [...MILESTONES].reverse().find(m => m <= count) ?? 0
  return {
    count, minutes: minutesOf(all.map(x => x.w)), first: all[0]?.d || null,
    streak: { cur, best }, bestMonth: top ? { key: top[0], n: top[1] } : null,
    milestone: { prev: Math.min(prev, next), next },
  }
}

/** The workouts of a period, their minutes, the count of the period before, and what was trained. */
export function periodSummary(S, p) {
  const ws = inPeriod(S, p), byType = {}
  ws.forEach(w => { const t = workoutType(w); byType[t] = (byType[t] || 0) + 1 })
  return { n: ws.length, minutes: minutesOf(ws), prevN: inPeriod(S, prevPeriod(p)).length, byType, workouts: ws }
}

/** Sets per muscle in a period (lib/muscles.js loadOfWorkouts). */
export const bodyLoad = (S, p) => loadOfWorkouts(inPeriod(S, p))

/* ---------- records and strength ---------- */

/**
 * The sets in a period that beat the exercise's best estimated max so far, newest first. An
 * exercise's first session sets the bar and is not a record of its own.
 */
export function recordsIn(S, p) {
  const ws = weekStartOf(S), best = {}, out = []
  for (const { w, d } of dated(S)) {
    for (const e of list(w.entries)) {
      const b = e?.id ? bestSetOf(e) : null
      if (!b) continue
      const prev = best[e.id]
      if (prev != null && b.est > prev + 0.05 && (!p || periodKey(p.k, d, ws) === p.key)) out.push({ d, id: e.id, w: b.w, r: b.r, gain: b.est - prev })
      if (prev == null || b.est > prev) best[e.id] = b.est
    }
  }
  return out.reverse()
}

const median = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] }

/**
 * The `n` most trained lifts with a real load: the middle estimate of their first three sessions
 * against the last three, and the best estimate of each month for the line. A light raise done
 * with a few kilos one arm swings too much to read as strength, so lifts under 10 kg (22 lb) are
 * left out.
 */
export function liftsGrowth(S, n = 4) {
  const series = {}
  for (const { w, d } of dated(S)) {
    for (const e of list(w.entries)) {
      const b = e?.id ? bestSetOf(e) : null
      if (b) (series[e.id] = series[e.id] || []).push([d, b.est])
    }
  }
  const floor = S?.unit === 'lb' ? 22 : 10
  return Object.entries(series)
    .filter(([, s]) => s.length >= 6 && median(s.map(x => x[1])) >= floor)
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
    .slice(0, n)
    .map(([id, s]) => {
      const was = median(s.slice(0, 3).map(x => x[1])), now = median(s.slice(-3).map(x => x[1]))
      const months = {}
      s.forEach(([d, est]) => { const m = d.slice(0, 7); months[m] = Math.max(months[m] || 0, est) })
      return {
        id, was, now, sessions: s.length, change: Math.round((now / was - 1) * 100),
        monthly: Object.keys(months).sort().map(m => ({ m, est: months[m] })),
      }
    })
}

/* ---------- habits ---------- */

/** Workouts per weekday in the week's order, the usual starting hour and length, workouts a week. */
export function habits(S, today) {
  const ws = weekStartOf(S), all = dated(S)
  const weekdays = Array(7).fill(0), hours = {}
  for (const { w, d } of all) {
    weekdays[weekDayOffset(day(d).getDay(), ws)]++
    if (Number.isFinite(w.start)) { const h = Math.round(new Date(w.start).getHours() + new Date(w.start).getMinutes() / 60) % 24; hours[h] = (hours[h] || 0) + 1 }
  }
  const timed = all.filter(x => workoutDuration(x.w) > 0)
  const top = Object.entries(hours).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]
  const span = all.length ? Math.max(1, Math.round((day(today) - day(weekKey(all[0].d, ws))) / 864e5 + 1) / 7) : 1
  return {
    weekdays,
    hour: top ? +top[0] : null,
    minutes: timed.length ? Math.round(minutesOf(timed.map(x => x.w)) / timed.length) : null,
    perWeek: all.length / span,
  }
}
