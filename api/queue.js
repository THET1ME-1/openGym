// Floating coach week — the "what's next" rule for web-push reminders. Hand-copied (not
// imported) from frontend/src/lib/queue.js / lib/history.js: the same rules on both sides, kept
// as a tiny standalone module here (rather than inline in server.js) so it can be unit-tested
// without booting the whole server. `S.queue` is written by a planner — any API client that PUTs
// state with a queue (a coaching agent, a script) — or by the frontend's own rotation feature
// (marked by `rotationId`; see frontend/src/lib/rotation.js). Three rules live here:
//
// DONE RULE (shared with the frontend, and the rule a planner has to mirror): a queue session
// counts as done once a finished workout on its routine exists, started at/after the queue was
// applied (`S.queue.since`) — or a "past workout" logged with an early clock but DATED inside the
// week (on or after `startsOn`) whose merged name (`'A + B'`) names the routine under its current
// title. The date bound keeps a past week's workout, which a planner's reused ids and names can
// make look identical, from counting. Only finished workouts (`S.workouts`) count; an in-progress
// session never does. Missed sets are the planner's business, not the queue's. A queue with
// `strict: true` (the app's "Start new pass") drops the dated name clause: only a workout started
// at/after `since` counts, so a session logged earlier that day stays the old pass's.
//
// NEXT RULE (shared with the frontend): once `startsOn` is reached, the day's session is the
// first not-done one in slot order — unless pins say otherwise.
//
// PINS (shared with the frontend; a planner need not read them — `dayPlan` is the athlete's): the
// day sheet can give a session a day by writing the per-date override that already exists,
// `S.dayPlan[iso] = <queue routine id>`; nothing new is stored. An active pin is a dayPlan entry
// dated today or later that names a session still to do. On its day the pinned session is the
// day's session, ahead of the floating order; on every other day from today on the floating rule
// skips it. A pin on a past day is stale (the session floats again), and a pin on a done session
// is fulfilled (`pinState === 'done'`) and reads as no override at all. Pins change which session
// is NEXT, never what counts as DONE, so the tally a planner reads is untouched.
function routineIdsOf(w) {
  return Array.isArray(w.routineIds) ? w.routineIds : (w.routineId ? [w.routineId] : []);
}
function nameParts(w) {
  return String(w.name || '').split(' + ');
}
// The reminder tick runs everything below every ten seconds for each profile with a reminder on,
// over whatever its state file holds: a queue, routines and workouts of any length a 5 MB PUT
// allows. So each function reads each list once and looks things up in Sets, never walking one
// list inside a walk of another. The nested walks (indexOf inside filter, the workouts once per
// session, the routines once per weekday entry) held the event loop for minutes on a crafted
// file, and every other user's requests and reminders waited behind it.
//
// The sessions of `q` that count as done under the DONE RULE, in one pass over the workouts. A
// session's name is that of the first routine with its id, as the rule reads it. The pass stops
// once every session is done.
function doneIds(S, q) {
  const want = new Set(q.ids), names = new Map(), done = new Set();
  for (const r of S.routines || []) if (want.has(r?.id) && !names.has(r.id)) names.set(r.id, r.name);
  for (const w of S.workouts || []) {
    if (done.size === want.size) break;
    const ids = routineIdsOf(w);
    const byClock = (w.start ?? 0) >= S.queue.since;
    const byName = S.queue.strict !== true && String(w.d || '') >= q.startsOn;
    if (!byClock && !byName) continue;
    let parts;
    for (const id of ids) {
      if (!want.has(id) || done.has(id)) continue;
      if (byClock || (parts ??= nameParts(w)).includes(names.get(id))) done.add(id);
    }
  }
  return done;
}
// The calendar date of an instant where the USER is. The frontend's fallback for a missing
// startsOn is the device's local date of the apply; the closest thing here is the zone the
// reminder already fires by (S.reminder.tz), so the two copies name the same day. UTC when the
// zone is unset or invalid (Intl throws on an unknown zone).
function dayIn(ms, tz) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms));
    const g = t => parts.find(x => x.type === t)?.value;
    return `${g('year')}-${g('month')}-${g('day')}`;
  } catch { return new Date(ms).toISOString().slice(0, 10); }
}
// Tolerant reader, as in the frontend: a missing or malformed queue reads as none. A missing
// startsOn means active since the day of the apply (dayIn above); a session whose routine was
// deleted is dropped from the week (the frontend's queue.js does the same — it could never be
// started or logged).
function queueOf(S) {
  const q = S.queue;
  if (!q || typeof q !== 'object' || !Array.isArray(q.ids)) return null;
  const startsOn = typeof q.startsOn === 'string' ? q.startsOn : dayIn(q.since || 0, S.reminder?.tz);
  // First valid occurrence of each id — the same normalization as the frontend's queueOf.
  const known = new Set((S.routines || []).map(r => r?.id));
  const ids = [...new Set(q.ids)].filter(id => known.has(id));
  if (!ids.length) return null;
  return { ids, startsOn };
}
// The reminder tick only ever asks "what's next right now" — there is no separate "today" to
// preview a different date against, so `today` in the spec's `next(iso, today)` is just `iso`.
// That collapses `iso === max(today, startsOn)` to the equivalent, simpler `iso >= startsOn`, and
// "pins dated today or later" to "pins dated `iso` or later".
function queueNext(S, iso) {
  const q = queueOf(S);
  if (!q || iso < q.startsOn) return null;
  const done = doneIds(S, q);
  const remaining = q.ids.filter(id => !done.has(id));
  const open = new Set(remaining);
  const pins = Object.entries(S.dayPlan || {}).filter(([d, id]) => d >= iso && open.has(id));
  const here = pins.find(([d]) => d === iso);
  if (here) return here[1];
  const pinned = new Set(pins.map(([, id]) => id));
  return remaining.find(id => !pinned.has(id)) ?? null;
}

// What a per-date override pointing at `id` means for the queue: 'open' — a pin on a session
// still to do (its day's session, skipped elsewhere); 'done' — a fulfilled pin, to be read as no
// override; null — not a queue session (no queue, a malformed one, a routine override, 'rest', a
// deleted routine), so the plain override rules apply.
export function pinState(S, id) {
  const q = queueOf(S);
  if (!q || !id || !q.ids.includes(id)) return null;
  return doneIds(S, q).has(id) ? 'done' : 'open';
}

// A weekday can hold a routine-id list (combine routines); the reminder only needs the first.
// The `?.` on each routine entry is this copy's own: it reads whatever is on disk, including a
// file written before PUT /api/data dropped null entries.
// Per-date overrides: 'rest' -> null; a pin on an open queue session -> that session; a pin on a
// done one is fulfilled and ignored; an explicit routine id -> that id. Otherwise a live queue's
// next session wins over the plain weekday assignment, falling back to the weekday only once the
// queue is finished, not yet started, or absent.
export function effectiveRoutineId(S, iso) {
  const ov = S.dayPlan?.[iso];
  if (ov === 'rest') return null;
  const pin = pinState(S, ov);
  if (pin === 'open') return ov;
  if (!pin && ov && S.routines?.some(r => r?.id === ov)) return ov;
  const q = queueNext(S, iso);
  if (q) return q;
  // Fork: the active program on its circle of dates — hand-copied from frontend lib/cycle-core.js
  const circle = queueOf(S) ? undefined : cycleIdOn(S, iso);
  if (circle !== undefined) return circle;
  const wd = new Date(iso + 'T12:00:00').getDay();
  // The planner's weekday pointers stay hidden on a live queue day even when it has no session for
  // it (every remaining one pinned to another day): those sessions have their days.
  const live = queueLiveOn(S, iso);
  const list = [].concat(S.week?.[wd] || []);
  if (!list.length) return null;
  const known = new Set((S.routines || []).map(r => r?.id));
  const queued = live ? new Set(S.queue.ids) : null;
  return list.find(id => known.has(id) && !(live && queued.has(id))) || null;
}

// The program's day on `iso` (its first routine, or null for a day off); undefined when no week
// of dates runs, so the weekday plan answers instead. The week as it went (frontend lib/cycle-core.js weekOf, the same rules): a date with a workout
// logged is that workout; the open days of the plan take the program's workouts not done yet this
// week, in the program's order. Asked for the day the reminder is about, so today is `iso`.
function cycleIdOn(S, iso) {
  const c = runningCycle(S);
  if (!c) return undefined;
  const at = ((between(c.start, iso) % c.length) + c.length) % c.length;
  const start = noonOf(iso); start.setDate(start.getDate() - at);
  const startIso = isoOf(start);
  const logged = {}, done = [];
  for (const w of Array.isArray(S.workouts) ? S.workouts : []) {
    const d = typeof w?.d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(w.d) ? w.d : Number.isFinite(w?.start) ? isoOf(new Date(w.start)) : null;
    const k = d ? between(startIso, d) : -1;
    if (k < 0 || k >= WEEK) continue;
    const ids = Array.isArray(w.routineIds) && w.routineIds.length ? w.routineIds : w.routineId ? [w.routineId] : [];
    (logged[k] ||= []).push(...ids);
    done.push(...ids);
  }
  if (logged[at]) return logged[at][0] || null;
  // Fork (20.12.2026): this week's own days (weekDays), and nothing before the day it started
  const entries = weekDays(c, startIso).map((d, index) => ({ ...d, index })).sort((a, b) => a.at - b.at || a.index - b.index);
  const left = entries.map(e => e.id);
  done.forEach(id => { const i = left.indexOf(id); if (i >= 0) left.splice(i, 1); });
  let k = 0;
  for (const e of entries) {
    if (c.from && isoOf(new Date(start.getFullYear(), start.getMonth(), start.getDate() + e.at, 12)) < c.from) continue;
    if (logged[e.at] || k >= left.length) continue;
    const id = left[k++];
    if (e.at === at) return id;
  }
  return null;
}

/**
 * The running program's circle of dates ({ length, start, days: [{ id, at }] }, known routines
 * only), or null when no circle runs. The Coach reads it too (core/payload.js).
 */
export function runningCycle(S) {
  if (S?.scheduleMode !== 'cycle' || !S.activeProgramId) return null;
  const known = new Set((Array.isArray(S.routines) ? S.routines : []).map(r => r?.id));
  const p = (Array.isArray(S.programs) ? S.programs : []).find(x => x?.id === S.activeProgramId);
  const raw = Array.isArray(S.rotation?.sequence) ? S.rotation.sequence : p?.days;
  const order = (Array.isArray(raw) ? raw : []).filter(d => d === 'rest' || known.has(d));
  const saved = S.cycles?.[S.activeProgramId];
  const length = Number(saved?.length);
  const usable = saved && Number.isInteger(length) && length >= 3 && length <= 28 && /^\d{4}-\d{2}-\d{2}$/.test(saved.start || '') && Array.isArray(saved.days);
  const extras = cycleExtras(saved, known);
  if (!usable) return { ...defaultCycle(S, order), ...extras };
  const days = saved.days.filter(d => d && typeof d.id === 'string' && Number.isInteger(d.at) && d.at >= 0 && d.at < length && known.has(d.id));
  const week = asWeek(S, { length, start: saved.start, days }, isoOf(new Date()));
  // A program this copy holds no days for at all (gone, or not synced yet): the week as saved
  if (!Array.isArray(raw)) return { ...week, ...extras };
  const out = { ...followProgram(week, order), ...extras };
  // The weeks still to come follow the program's days as the week of now does: this week from
  // today on only; a week already past, or days kept for weeks some of which are past, stay
  const today = isoOf(new Date());
  const lo = ((between(out.start, today) % WEEK) + WEEK) % WEEK;
  const d0 = noonOf(today); d0.setDate(d0.getDate() - lo);
  const first = isoOf(d0);
  if (out.before) {
    out.before = out.before.map((b, i) => {
      const after = i ? extras.before[i - 1].until : null;
      return after && after >= first ? { until: b.until, days: followProgram({ ...out, days: b.days }, order).days } : b;
    });
  }
  if (out.weeks) {
    out.weeks = Object.fromEntries(Object.entries(out.weeks).map(([k, d]) => [k, k < first ? d : followProgram({ ...out, days: d }, order, k === first ? lo : 0).days]));
  }
  return out;
}

// Fork (frontend lib/cycle-core.js extrasOf, the same rules): `from` the day the program was
// started, `before` [{ until, days }] the days of the weeks starting before `until`, `weeks` a week
// of its own by its first day. weekDays picks the days of the week starting on `first`.
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
function cycleExtras(saved, known) {
  const clean = days => days.filter(d => d && typeof d.id === 'string' && Number.isInteger(d.at) && d.at >= 0 && d.at < WEEK && known.has(d.id)).map(d => ({ id: d.id, at: d.at }));
  const out = {};
  if (typeof saved?.from === 'string' && ISO_DAY.test(saved.from)) out.from = saved.from;
  const before = (Array.isArray(saved?.before) ? saved.before : [])
    .filter(b => b && typeof b.until === 'string' && ISO_DAY.test(b.until) && Array.isArray(b.days))
    .map(b => ({ until: b.until, days: clean(b.days) }))
    .sort((a, b) => a.until.localeCompare(b.until));
  if (before.length) out.before = before;
  const keys = saved?.weeks && typeof saved.weeks === 'object' ? Object.keys(saved.weeks).filter(k => ISO_DAY.test(k) && Array.isArray(saved.weeks[k])).sort() : [];
  if (keys.length) out.weeks = Object.fromEntries(keys.map(k => [k, clean(saved.weeks[k])]));
  return out;
}
function weekDays(c, first) {
  if (c.weeks?.[first]) return c.weeks[first];
  const b = (c.before || []).find(x => first < x.until);
  return b ? b.days : c.days;
}

// The circle is always a week since 19.12.2026, from a fixed first day of a week (frontend
// lib/cycle-core.js, the same rules): Monday 1 January 2024, or Sunday 31 December 2023.
const WEEK = 7;
const isoOf = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const noonOf = s => new Date(s + 'T12:00:00');
const epochOf = S => (S.weekStart === 0 ? '2023-12-31' : '2024-01-01');
const between = (a, b) => Math.round((noonOf(b) - noonOf(a)) / 864e5);

// A circle saved before the week: each workout on the weekday of its date in the round holding `ref`
function asWeek(S, c, ref) {
  const start = epochOf(S);
  if (c.length === WEEK && ((between(start, c.start) % WEEK) + WEEK) % WEEK === 0) return { length: WEEK, start, days: c.days };
  const ws = S.weekStart === 0 ? 0 : 1;
  const round = Math.floor(between(c.start, ref) / c.length);
  const used = new Set(), days = [];
  for (const d of [...c.days].sort((a, b) => a.at - b.at)) {
    const date = noonOf(c.start); date.setDate(date.getDate() + round * c.length + d.at);
    let at = (date.getDay() - ws + WEEK) % WEEK;
    for (let k = 0; k < WEEK && used.has(at); k++) at = (at + 1) % WEEK;
    used.add(at);
    days.push({ id: d.id, at });
  }
  return { length: WEEK, start, days };
}

// The saved week kept in step with the program's days: a day taken out leaves, a day added
// takes the first free day, with every day taken it shares the one with the fewest.
// Fork: with `lo` (this week, today's day of it) the days before it stay as they went, a day
// added goes on a day from `lo` on (frontend lib/cycle-core.js followProgram, the same rules)
function followProgram(c, order, lo = 0) {
  const left = order.filter(d => d !== 'rest');
  const kept = c.days.filter(d => { const i = left.indexOf(d.id); if (i >= 0) left.splice(i, 1); return i >= 0 || d.at < lo; });
  const count = Array(WEEK).fill(0);
  kept.forEach(d => { count[d.at]++; });
  const open = count.slice(lo);
  for (const id of left) {
    let k = open.indexOf(0);
    if (k < 0) k = open.indexOf(Math.min(...open));
    open[k]++;
    kept.push({ id, at: lo + k });
  }
  return { length: WEEK, start: c.start, days: kept.map(d => ({ id: d.id, at: d.at })) };
}

function defaultCycle(S, order) {
  const start = epochOf(S);
  if (order.includes('rest') && order.length <= WEEK) {
    return { length: WEEK, start, days: order.map((id, at) => ({ id, at })).filter(d => d.id !== 'rest') };
  }
  const ids = order.filter(d => d !== 'rest');
  const ws = S.weekStart === 0 ? 0 : 1;
  const onWeek = id => Object.entries(S.week || {}).find(([, v]) => [].concat(v || []).includes(id))?.[0];
  const fromWeek = ids.map(onWeek);
  if (ids.length && fromWeek.every(w => w != null) && new Set(fromWeek).size === ids.length) {
    return { length: WEEK, start, days: ids.map((id, i) => ({ id, at: (+fromWeek[i] - ws + WEEK) % WEEK })) };
  }
  return { length: WEEK, start, days: ids.map((id, i) => ({ id, at: Math.floor(i * WEEK / Math.max(1, ids.length)) % WEEK })) };
}

// Is `iso` a day the queue speaks for, with sessions still to do? (`today === iso` here, so
// "the queue's day" is any day from startsOn on.)
export function queueLiveOn(S, iso) {
  const q = queueOf(S);
  if (!q || iso < q.startsOn) return false;
  const done = doneIds(S, q);
  return q.ids.some(id => !done.has(id));
}
