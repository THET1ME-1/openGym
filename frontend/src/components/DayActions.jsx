// What a day of Home's calendar offers when it is tapped (fork): its workouts, the day's plan (a
// rest day, another session, a note: sheets.jsx DayOverride), a workout trained and never logged,
// a weigh-in on that day, the measurements. A future day has only its plan to change.
import { menuSheet, dayOverrideSheet, workoutDetailSheet, logPastWorkoutSheet, bwSheet } from '../sheets.jsx'
import { t, tn, dateLocale } from '../lib/i18n.js'
import { fmtDur } from '../lib/format.js'
import { dayState } from '../lib/home-calendar.js'
import { workoutDuration } from '../lib/history.js'
import { glyphOf } from '../lib/glyphs.js'

const cap = s => (s ? s[0].toLocaleUpperCase(dateLocale()) + s.slice(1) : s)

/** The sheet's title, subtitle and rows for `iso`; kept apart from the sheet so it can be tested. */
export function dayActions(S, iso, today, nav) {
  const st = dayState(S, iso, today)
  const routineOf = id => (S.routines || []).find(r => r.id === id)
  const planned = st.kind === 'done' ? [] : st.routineIds.map(routineOf).filter(Boolean)
  const title = cap(new Intl.DateTimeFormat(dateLocale(), { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(iso + 'T12:00:00')))
  const subtitle = st.workouts.length ? tn('{0} workout', '{0} workouts', st.workouts.length)
    : planned.length ? planned.map(r => r.name).join(', ')
    : st.note ? st.note.text || t('Rest day') : t('Rest day')
  const past = iso <= today
  const items = [
    ...st.workouts.map(w => ({
      icon: glyphOf(routineOf((w.routineIds || [w.routineId])[0])?.emoji) || 'dumbbell',
      label: w.name || t('Workout'), sub: workoutDuration(w) ? fmtDur(workoutDuration(w)) : undefined,
      chevron: true, onClick: () => workoutDetailSheet(w),
    })),
    { icon: 'calendar', label: t('Change the plan for this day'), sub: t('The day sheet: a rest day, another session, a note'), chevron: true, onClick: () => dayOverrideSheet(iso) },
    past && !S.active && { icon: 'history', label: t('Log a past workout'), onClick: () => logPastWorkoutSheet({ iso, routineIds: planned.map(r => r.id) }) },
    past && { icon: 'scale', label: t('Log body weight'), onClick: () => bwSheet({ date: iso }) },
    past && { icon: 'ruler', label: t('Body measurements'), chevron: true, onClick: () => nav('/measurements') },
  ].filter(Boolean)
  return { title, subtitle, items }
}

export function dayActionsSheet(S, iso, today, nav) {
  menuSheet(dayActions(S, iso, today, nav))
}
