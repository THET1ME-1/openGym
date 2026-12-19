import Icon from './Icon.jsx'
import Elapsed from './Elapsed.jsx'
import { useStore } from '../store/useStore.js'
import { t, tn } from '../lib/i18n.js'
import { exerciseNameFor } from '../lib/i18n-core.js'
import { DAYN, exCount, fmtDate, fmtDur, fmtNum, fmtVol } from '../lib/format.js'
import { effectiveRoutineIds, effectiveRoutines, nextTrainingDay, sessionVolume, workoutDay } from '../lib/history.js'
import { dayState, exerciseSummary } from '../lib/home-calendar.js'
import { routineColor } from '../lib/day-colors.js'
import { activeProgramOf } from '../lib/programs.js'
import { REST, scheduleModeOf } from '../lib/rotation.js'
import { queueOf } from '../lib/queue.js'
import { glyphOf } from '../lib/glyphs.js'
import { dayNoteLine } from '../lib/day-notes.js'
import { exOr } from '../lib/exercises.js'
import { toMeasurementDisplay } from '../lib/measurements.js'
import { dayOverrideSheet, startFlow, starterPlanSheet, workoutDetailSheet } from '../sheets.jsx'

// The card under Home's calendar (fork redesign): whatever day is selected, today by default.
// Today: the session to start, the one running, the one done, a rest day, or no plan yet. Another
// day: what was trained, what is planned, a missed or moved session, a note, a day off. Beside it
// the narrow button: on today it opens the other workouts (DayPickerSheet), on another day it
// brings the card back to today.

const idsOf = w => (Array.isArray(w.routineIds) ? w.routineIds : w.routineId ? [w.routineId] : [])
const setCount = r => (r?.ex || []).reduce((n, e) => n + (Number(e.sets) || 0), 0)

function exLine(r) {
  const { head, more } = exerciseSummary((r?.ex || []).map(e => exerciseNameFor(exOr(e.id))), 2)
  return more ? t('{0} and {1} more', head, more) : head
}

// The last finished session of a routine before `iso`
function lastOf(S, id, iso) {
  return S.workouts.filter(w => idsOf(w).includes(id) && workoutDay(w) < iso)
    .sort((a, b) => workoutDay(b).localeCompare(workoutDay(a)))[0] || null
}

function Glyph({ S, id, icon }) {
  const r = id && S.routines.find(x => x.id === id)
  if (!r) return <span className="gl plain"><Icon name={icon || 'moon'} /></span>
  return <span className="gl"><Icon name={glyphOf(r.emoji)} /></span>
}

function Meas({ S, st }) {
  if (!st.meas) return null
  const bw = st.meas && [...S.bodyweight].reverse().find(b => b.d === st.iso)
  const entry = st.meas === 'ruler' && S.measurements.find(e => e.d === st.iso)
  const unit = S.unit || 'kg'
  const parts = entry ? ['waist', 'chest', 'hips'].filter(k => entry[k] != null).map(k => t({ waist: 'Waist', chest: 'Chest', hips: 'Hips' }[k]) + ' ' + fmtNum(toMeasurementDisplay(entry[k], unit, { key: k }))) : []
  return <div className="chips">
    {bw && <span><Icon name="scale" />{fmtNum(bw.w)} {unit}</span>}
    {parts.length > 0 && <span><Icon name="ruler" />{parts.join(' · ')}</span>}
  </div>
}

export default function DayCard({ S, today, sel, onToday, onPick, nav }) {
  const update = useStore(s => s.update)
  const isToday = sel === today
  const st = dayState(S, sel, today)
  const kick = isToday ? t('Today') : fmtDate(sel, true)
  let body = null, color = null

  if (isToday) {
    const todayRoutines = effectiveRoutines(S, today)
    const routine = todayRoutines[0] || null
    const editing = !!S.active?.editingWorkoutId
    const loggedToday = S.workouts.filter(w => workoutDay(w) === today)
    const queueIds = queueOf(S)?.ids || []
    const covered = id => !queueIds.includes(id) && loggedToday.some(w => idsOf(w).includes(id))
    const doneToday = (todayRoutines.every(r => covered(r.id)) && loggedToday.at(-1)) || null
    const rotating = scheduleModeOf(S) === 'rotation'

    if (S.active) {
      const A = S.active, id = A.routineIds?.[0]
      color = id ? routineColor(S, id) : null
      const entries = A.entries || []
      const doneEx = entries.filter(e => (e.sets || []).length && e.sets.every(s => s.done)).length
      const next = entries.find(e => !(e.sets || []).every(s => s.done))
      body = <>
        <div className="top"><Glyph S={S} id={id} icon="play" /><div>
          <div className="k">{editing ? t('Edit') : <>{t('In progress')}{A.start > 0 && <> · <Elapsed start={A.start} /></>}</>}</div>
          <div className="ttl">{A.name}</div></div></div>
        {entries.length > 0 && <>
          <div className="meta">{t('{0} of {1} exercises', doneEx, entries.length)}</div>
          <div className="hm-prog">{entries.map((e, i) => <i key={i} className={i < doneEx ? 'on' : ''} />)}</div>
        </>}
        <div className="bot"><span className="last">{next ? exerciseSummary([exerciseNameFor(exOr(next.id))], 1).head : ''}</span>
          <button className="hm-go" onClick={() => nav('/workout')}><span className="pc"><Icon name="play" /></span>{editing ? t('Edit') : t('Resume')}</button></div>
      </>
    } else if (doneToday) {
      const id = idsOf(doneToday)[0]
      color = id ? routineColor(S, id) : null
      body = <>
        <div className="top"><Glyph S={S} id={id} icon="checkCircle" /><div>
          <div className="k">{t('Today')} · {t('Done')}</div><div className="ttl">{doneToday.name || t('Workout done')}</div></div></div>
        <div className="stats">
          <div><b>{fmtDur(Math.max(0, (doneToday.end || doneToday.start) - doneToday.start))}</b><span>{t('Duration')}</span></div>
          <div><b>{fmtVol(sessionVolume(doneToday, S), S.unit)}</b><span>{t('Volume')}</span></div>
        </div>
        <div className="row2"><button className="hm-ghost" onClick={() => workoutDetailSheet(doneToday)}>{t('Open')}<Icon name="chevronRight" /></button></div>
      </>
    } else if (!S.routines.length) {
      body = <>
        <div className="top"><span className="gl plain"><Icon name="clipboard" /></span><div>
          <div className="k">{t('Today')}</div><div className="ttl">{t('No plan yet')}</div></div></div>
        <div className="note">{t('Set up your weekly routine to get going, or grab a ready-made starter plan.')}</div>
        <div className="row2">
          <button className="hm-go" onClick={starterPlanSheet}><span className="pc"><Icon name="play" /></span>{t('Load starter plan')}</button>
          <button className="hm-ghost" onClick={() => nav('/plan')}>{t('Build my own plan')}</button>
        </div>
      </>
    } else if (routine) {
      color = routineColor(S, routine.id)
      const prev = lastOf(S, routine.id, today)
      const sets = todayRoutines.reduce((n, r) => n + setCount(r), 0)
      const exN = todayRoutines.reduce((n, r) => n + (r.ex || []).length, 0)
      const ovr = S.dayPlan[today] !== undefined
      const todayName = todayRoutines.map(r => r.name).join(' + ')
      body = <>
        <div className="top"><Glyph S={S} id={routine.id} /><div>
          <div className="k">{t('Today')}{ovr ? ' · ' + t('rescheduled') : ''}</div>
          <div className={'ttl' + (todayName.length > 12 ? ' long' : '')}>{todayName}</div></div></div>
        <div className="meta">{exCount(exN)}{sets ? ' · ' + tn('{0} set', '{0} sets', sets) : ''}</div>
        {exLine(routine) && <div className="ex">{exLine(routine)}</div>}
        <div className="bot">
          <span className="last">{prev ? <>{t('Last time')}<br /><b>{fmtDate(workoutDay(prev))} · {fmtDur(Math.max(0, (prev.end || prev.start) - prev.start))}</b></> : ''}</span>
          <button className="hm-go" onClick={() => startFlow(effectiveRoutineIds(S, today))}><span className="pc"><Icon name="play" /></span>{t('Begin')}</button>
        </div>
      </>
    } else if (rotating && !queueOf(S)) {
      body = <>
        <div className="top"><span className="gl plain"><Icon name="repeat" /></span><div>
          <div className="k">{t('Today')}</div><div className="ttl">{t('Rest day')}</div></div></div>
        <div className="note">{t('No rotation yet. Add routines to it in Plan.')}</div>
        <div className="row2"><button className="hm-ghost" onClick={() => nav('/plan')}>{t('Set up in Plan')}</button></div>
      </>
    } else {
      // A loop managed here has no weekday of its own, so it never names one for the next session
      const plannerQueue = !!queueOf(S) && !queueOf(S).rotationId
      const next = !(rotating && !plannerQueue) ? nextTrainingDay(S, today) : null
      body = <>
        <div className="top"><span className="gl plain"><Icon name="moon" /></span><div>
          <div className="k">{t('Today')}</div><div className="ttl">{t('Rest day')}</div></div></div>
        {next && <div className="note">{t('Next session: {0}, {1}', t(DAYN[next.weekday]), next.routine.name)}</div>}
        <div className="row2"><button className="hm-go light" onClick={onPick}><span className="pc"><Icon name="play" /></span>{t('Train anyway')}</button></div>
      </>
    }
  } else {
    const id = st.routineIds[0]
    const names = st.routineIds.map(x => S.routines.find(r => r.id === x)?.name).filter(Boolean).join(' + ')
    const r = id && S.routines.find(x => x.id === id)
    if (st.kind === 'done') {
      const w = st.workouts[0]
      color = id ? routineColor(S, id) : null
      body = <>
        <div className="top"><Glyph S={S} id={id} icon="checkCircle" /><div>
          <div className="k">{kick}</div><div className="ttl">{w.name || names || t('Workout done')}</div></div></div>
        <div className="stats">
          <div><b>{fmtDur(Math.max(0, (w.end || w.start) - w.start))}</b><span>{t('Duration')}</span></div>
          <div><b>{fmtVol(sessionVolume(w, S), S.unit)}</b><span>{t('Volume')}</span></div>
          {st.workouts.length > 1 && <div><b>+{st.workouts.length - 1}</b><span>{t('Workouts')}</span></div>}
        </div>
        <Meas S={S} st={st} />
        <div className="row2"><button className="hm-ghost" onClick={() => workoutDetailSheet(w)}>{t('Open')}<Icon name="chevronRight" /></button></div>
      </>
    } else if (st.kind === 'plan') {
      color = id ? routineColor(S, id) : null
      body = <>
        <div className="top"><Glyph S={S} id={id} /><div>
          <div className="k">{kick} · {st.ovr ? t('rescheduled') : t('Planned')}</div><div className={'ttl' + (names.length > 12 ? ' long' : '')}>{names}</div></div></div>
        <div className="meta">{exCount((r?.ex || []).length)}{setCount(r) ? ' · ' + tn('{0} set', '{0} sets', setCount(r)) : ''}</div>
        {exLine(r) && <div className="ex">{exLine(r)}</div>}
        <div className="row2">
          <button className="hm-ghost" onClick={() => dayOverrideSheet(sel)}><Icon name="repeat" />{t('Reschedule')}</button>
          <button className="hm-ghost" onClick={() => update(s => { s.dayPlan[sel] = 'rest' })}><Icon name="moon" />{t('Make it a rest day')}</button>
        </div>
      </>
    } else if (st.kind === 'missed') {
      color = id ? routineColor(S, id) : null
      body = <>
        <div className="top"><Glyph S={S} id={id} /><div>
          <div className="k">{kick} · {t('missed')}</div><div className={'ttl' + (names.length > 12 ? ' long' : '')}>{names}</div></div></div>
        <div className="note">{t('Nothing was logged. If you trained, add it as a past workout.')}</div>
        <Meas S={S} st={st} />
        <div className="row2"><button className="hm-ghost" onClick={() => dayOverrideSheet(sel)}><Icon name="plus" />{t('Log a past workout')}</button></div>
      </>
    } else if (st.kind === 'noted') {
      body = <>
        <div className="top"><span className="gl plain"><Icon name="note" /></span><div>
          <div className="k">{kick}</div><div className="ttl">{t('Day note')}</div></div></div>
        <div className="note">{dayNoteLine(st.note, t)}</div>
        <Meas S={S} st={st} />
        <div className="row2"><button className="hm-ghost" onClick={() => dayOverrideSheet(sel)}><Icon name="pencil" />{t('Edit note')}</button></div>
      </>
    } else {
      const past = sel < today
      body = <>
        <div className="top"><span className="gl plain"><Icon name={st.kind === 'moved' ? 'repeat' : st.meas || 'moon'} /></span><div>
          <div className="k">{kick}{st.kind === 'moved' ? ' · ' + t('Rescheduled') : ''}</div><div className="ttl">{t('Rest day')}</div></div></div>
        <Meas S={S} st={st} />
        <div className="row2"><button className="hm-ghost" onClick={() => dayOverrideSheet(sel)}><Icon name="plus" />{past ? t('Log a past workout') : t('Plan a session')}</button></div>
      </>
    }
  }

  // The narrow button: the other days of the running program as dots on today, the way back elsewhere
  const program = activeProgramOf(S, t('My program'))
  const current = isToday ? effectiveRoutineIds(S, today)[0] : null
  const others = (program?.days || S.routines.map(r => r.id)).filter((x, i, a) => x !== REST && x !== current && a.indexOf(x) === i && S.routines.some(r => r.id === x)).slice(0, 4)

  return <section className="hm-day">
    <div key={sel + (S.active ? 'a' : '')} className="hm-card" style={color ? { '--dc': color } : undefined}>{body}</div>
    {isToday
      ? <button className="hm-alt" onClick={onPick} aria-label={t('Choose a different workout')}>
          <span className="dots">{others.map(x => <i key={x} style={{ '--dc': routineColor(S, x) }} />)}<i className="pl" /></span>
          <span className="vt">{t('Switch')}</span>
          <span className="sw"><Icon name="swap" /></span>
        </button>
      : <button className="hm-alt" onClick={onToday} aria-label={t('Today')}>
          <span className="dots" />
          <span className="vt">{t('Today')}</span>
          <span className="sw"><Icon name="chevronRight" /></span>
        </button>}
  </section>
}
