import { useEffect, useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { exOr } from '../lib/exercises.js'
import { clampIncline, hasIncline, inclineFits, INCLINE_MAX, INCLINE_STEP } from '../lib/incline.js'
import { exerciseNameClass, exerciseNameFor, t } from '../lib/i18n.js'
import { fmtDate, fmtNum, fmtPlate } from '../lib/format.js'
import { EFFORT, effortOf, modeOf } from '../lib/history.js'
import { lastEntryFor, pinnedNoteFor, setsRepsOf, setSpanAt } from '../lib/history.js'
import { ownExerciseRest, ownSetRest } from '../lib/supersetFlow.js'
import { durationSheet } from '../components/DurationWheel.jsx'
import { REST_MAX, fmtRest, restWheelValue } from '../lib/duration.js'
import { effortColor, rirOf } from '../lib/effort.js'
import { progressionGuidance } from '../lib/progression-copy.js'
import {
  addCluster, addDrop, addSideCluster, addSideDrop, clustersOf, dropsOf,
  isFailureSet, isSideSet, isWarmupRow, nextBurstReps, toggleFailure, nextDropWeight, setClusterAt,
  setDropAt, setSideClusterAt, setSideDropAt, setSideField, withEntrySides, withConfigSides,
} from '../lib/workout-model.js'
import { weightIncrement, stepWeight } from '../lib/progression.js'
import { speedUnitOf, toSpeed, fromSpeed } from '../lib/speed.js'
import { effortPickerSheet, exerciseDetailSheet, exerciseHistorySheet, exerciseNoteSheet, menuSheet, barWeightSheet } from '../sheets.jsx'
import { asksLoadKind, baseWeightFor, loadKindFor, platesAtHand, platesOfSet, withLoadKind } from '../lib/plates.js'
import { usesBar } from '../lib/bar.js'
import { canHaveStack, ownedWeightsFor, stackOf, stepOwned } from '../lib/dumbbells.js'
import { adjustRestSheet } from '../components/RestTimer.jsx'
import { Rig, Stack, stackWindow } from '../components/Rig.jsx'
import { platePage, saveExerciseBar } from '../components/PlatePage.jsx'
import Icon from '../components/Icon.jsx'
import Media from '../components/Media.jsx'
import { hasWorkoutMedia } from '../components/WorkoutThumb.jsx'
import { Button, Stepper } from '../components/ui.jsx'
import './FocusView.css'

// Fork: the workout screen of the approved mockup (https://claude.ai/artifact/BUUetnU6zPcMqtAh2av2Bz),
// built on the author's Focus layout, which already does one set at a time with per-side sets,
// cardio, holds, drops, bursts and supersets. From the top: the exercise and last time, what is
// on the machine drawn (a bar or lever with its plates, or a pin stack), weight × reps big, the
// sets as capsules, and at the thumb "Done", with the rest counting down in its place after it.
// Everything about the set and the exercise is one sheet behind the round button beside it.

const firstIncomplete = entry => {
  const index = entry.sets.findIndex(set => !set.done)
  return index < 0 ? Math.max(0, entry.sets.length - 1) : index
}

const clampSet = (entry, index) => Math.min(Math.max(index, 0), Math.max(0, entry.sets.length - 1))

const supersetSequence = (entries, unit) => {
  const rounds = Math.max(0, ...unit.map(index => entries[index]?.sets?.length || 0))
  return Array.from({ length: rounds }, (_, setIdx) =>
    unit.filter(entryIdx => entries[entryIdx]?.sets?.[setIdx]).map(entryIdx => ({ entryIdx, setIdx })),
  ).flat()
}

const toggleWarmup = row => {
  const next = { ...row }
  if (isWarmupRow(next)) {
    delete next.phase
    delete next.warmup
  } else {
    next.phase = 'warmup'
    // A warm-up is never taken to failure (isFailureSet ignores it anyway); dropping the mark
    // keeps it from coming back if the row is made a work set again.
    delete next.failure
  }
  return next
}

const addDropTo = (row, target) => {
  if (isSideSet(row)) return addSideDrop(row, target?.intensifier?.pct)
  const drops = dropsOf(row).length ? dropsOf(row) : row.drops || []
  const base = drops.at(-1)?.w ?? row.w ?? 0
  return addDrop(row, { w: nextDropWeight(base, target?.intensifier?.pct), r: row.r || 0 })
}

const addBurstTo = (row, restSec) => {
  if (isSideSet(row)) return addSideCluster(row, restSec)
  const clusters = clustersOf(row).length ? clustersOf(row) : row.clusters || []
  const reps = nextBurstReps(clusters.at(-1)?.r ?? row.r ?? 0)
  return { ...addCluster(row, { r: reps, restSec }), r: (row.r || 0) + reps }
}

// Only a plan that differs from today's prescription is worth a line (today's is on screen).
function PlanBadge({ entry, mode }) {
  const planned = entry.planned && mode !== 'cardio' ? entry.planned : null
  if (!planned) return null
  const today = entry.target || {}
  const todaySets = today.sets || planned.sets || 1
  const inPlan = mode === 'time'
    ? today.sec == null || today.sec === planned.sec
    : today.reps == null || (planned.repsMin > 0 ? today.reps >= planned.repsMin && today.reps <= planned.reps : today.reps === planned.reps)
  if (todaySets === (planned.sets || 1) && inPlan)
    return entry.carried ? <span className="focus-badge plan">{t('reps from your last session')}</span> : null
  return <span className="focus-badge plan">{t('Plan: {0}', setsRepsOf({ ...planned, mode }))}</span>
}

// A big number with round − and + beside it, typed into as well.
// `aria` names the buttons the way the app's Stepper does ("Increase reps").
function BigStep({ value, onChange, step = 1, onStep, decimal = true, disabled, label, aria, small }) {
  const [draft, setDraft] = useState(null)
  const go = dir => onChange(onStep ? onStep(value, step, dir) : Math.max(0, Math.round(((Number(value) || 0) + dir * step) * 1000) / 1000))
  const commit = () => {
    if (draft == null) return
    const v = parseFloat(String(draft).replace(',', '.'))
    setDraft(null)
    if (Number.isFinite(v) && v >= 0) onChange(decimal ? Math.round(v * 1000) / 1000 : Math.round(v))
  }
  return <div className={'wf-step' + (small ? ' sm' : '')}>
    <button type="button" className="wf-rb" aria-label={aria ? `Decrease ${aria}` : t('Decrease')} disabled={disabled} onClick={() => go(-1)}><Icon name="minus" /></button>
    <input className="wf-big num" aria-label={label} inputMode={decimal ? 'decimal' : 'numeric'} disabled={disabled}
      style={{ width: Math.max(2, String(draft ?? fmtNum(Number(value) || 0)).length) + 0.4 + 'ch' }}
      value={draft ?? fmtNum(Number(value) || 0)} onFocus={e => { setDraft(fmtNum(Number(value) || 0)); e.target.select() }}
      onChange={e => setDraft(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') e.target.blur() }} />
    <button type="button" className="wf-rb" aria-label={aria ? `Increase ${aria}` : t('Increase')} disabled={disabled} onClick={() => go(1)}><Icon name="plus" /></button>
  </div>
}

// The rest after a set, in the place of Done: −15, the time (a tap sets it on the wheel), +15,
// pause and skip. Its own component, so the second-by-second count re-renders only this.
function RestInline() {
  const timer = useUI(s => s.timer)
  const { addRest, stopRest, pauseRest, resumeRest } = useUI.getState()
  if (!timer || timer.ready) return null
  const clock = sec => Math.floor(sec / 60) + ':' + String(Math.max(0, sec) % 60).padStart(2, '0')
  const total = timer.total || timer.left || 1
  const done = Math.min(1, Math.max(0, 1 - timer.left / total))
  if (timer.kind === 'switch') return <button type="button" className="wf-rest switch" onClick={stopRest}>
    <i className="wf-fill" style={{ transform: `scaleX(${done})` }} />
    <span className="wf-mid"><b className="num">{clock(timer.left)}</b><small>{t('Switch sides')}</small></span>
  </button>
  return <div className="wf-rest" role="timer">
    <i className="wf-fill" style={{ transform: `scaleX(${done})` }} />
    <button type="button" className="wf-pm" aria-label={t('Decrease') + ' 15s'} onClick={() => addRest(-15)}>−15</button>
    <button type="button" className="wf-mid" onClick={adjustRestSheet} aria-label={clock(timer.left) + '. ' + t('Change the time left')}>
      <b className="num">{clock(timer.left)}</b><small>{timer.paused ? t('Paused') : t('Rest')}</small>
    </button>
    <button type="button" className="wf-pm" aria-label={t('Increase') + ' 15s'} onClick={() => addRest(15)}>+15</button>
    <button type="button" className="wf-pm" aria-label={t(timer.paused ? 'Resume' : 'Pause')} onClick={timer.paused ? resumeRest : pauseRest}><Icon name={timer.paused ? 'play' : 'pause'} /></button>
    <button type="button" className="wf-skip" aria-label={t('Skip')} onClick={stopRest}><Icon name="skipForward" /></button>
  </div>
}

export default function FocusView({
  entryIdx, unit, onToggle, onToggleSide, onField, onMutateSet, onStartTimed,
  onAddSet, onAddWarmup, onRemoveSetAt, onCopySetAt, onProgressionSettings, onSwap, onSwapBackup, onRemoveExercise,
  onNoProg, onRest, routineUpdate, onMoveUp, onMoveDown, canMoveUp, canMoveDown, editing,
  busy, onSelectEntry, onAdvanceUnit, onFinish, onPairPrev, onPairNext, onUnpair, pointerEpoch,
}) {
  const S = useStore(state => state.S)
  const update = useStore(state => state.update)
  const resting = useUI(s => !!s.timer && !s.timer.ready)
  const speedUnit = speedUnitOf(S)
  const entry = S.active.entries[entryIdx]
  const ex = exOr(entry.id)
  const cfg = { ...(entry.target || {}), id: entry.id }
  const last = lastEntryFor(S, entry.id)
  const pinnedNote = pinnedNoteFor(S, entry.id)
  const guidance = progressionGuidance(entry.plan)
  // Exercise operations use indexes, so their local-only epoch discards stale pointers instead
  // of letting a moved, removed, or newly inserted entry inherit one.
  const [pointerState, setPointerState] = useState(() => ({ epoch: pointerEpoch, pointers: new Map() }))
  const pointers = pointerState.epoch === pointerEpoch ? pointerState.pointers : new Map()
  const stored = pointers.get(entryIdx)
  const setIdx = clampSet(entry, Number.isInteger(stored) ? stored : firstIncomplete(entry))
  const set = entry.sets[setIdx]
  const firstOpenSet = firstIncomplete(entry)
  const locked = !set.done && setIdx > firstOpenSet
  const readOnly = set.done || locked
  const mode = modeOf(cfg)
  const effort = effortOf(S)
  const effortField = EFFORT[effort]?.f
  const effortValue = effortField ? set[effortField] ?? null : null
  const effortTint = effortValue == null ? null : effortColor(rirOf({ [effortField]: effortValue }))
  const loadStep = weightIncrement(cfg, S.unit)
  // Bell to bell over the dumbbells you own, when the profile lists them (issue #376).
  const owned = mode === 'reps' ? ownedWeightsFor(S, cfg) : null
  const stepLoad = owned ? (v, _step, dir) => stepOwned(owned, v, dir) : stepWeight
  const side = isSideSet(set)
  const kind = loadKindFor(S, cfg)
  const bar = usesBar(ex)
  const base = baseWeightFor(S, ex)
  const asks = mode !== 'cardio' && asksLoadKind(S, cfg)
  // The plates of this weight last time, if they were put on (set.pl): the set opens with them.
  const sumPl = p => [...(p?.L || []), ...(p?.R || [])].reduce((t0, x) => t0 + x, 0)
  const hint = last?.sets?.find(s => s?.pl && Math.abs(base + sumPl(s.pl) - (set.w || 0)) < 0.001)?.pl || null
  const plates = mode === 'reps' && !side ? platesOfSet(set.pl || !hint ? set : { ...set, pl: hint }, kind, base, platesAtHand(S)) : null
  const stacked = mode !== 'cardio' && !plates && !asks && kind === 'none' && canHaveStack(ex)
  // The machine stays in view in the workout: the inline rest replaces the docked bar here.
  useEffect(() => {
    document.body.classList.add('wf-on')
    return () => document.body.classList.remove('wf-on')
  }, [])

  const selectSet = index => setPointerState(current => {
    const next = new Map(current.epoch === pointerEpoch ? current.pointers : [])
    next.set(entryIdx, clampSet(entry, index))
    return { epoch: pointerEpoch, pointers: next }
  })
  const sequence = unit.length > 1 ? supersetSequence(S.active.entries, unit) : []
  const sequenceIdx = sequence.findIndex(item => item.entryIdx === entryIdx && item.setIdx === setIdx)
  const clearPointer = index => setPointerState(current => {
    if (current.epoch !== pointerEpoch) return { epoch: pointerEpoch, pointers: new Map() }
    if (!current.pointers.has(index)) return current
    const next = new Map(current.pointers)
    next.delete(index)
    return { epoch: pointerEpoch, pointers: next }
  })
  const selectSequence = index => {
    const item = sequence[index]
    if (!item) return
    setPointerState(current => {
      const next = new Map(current.epoch === pointerEpoch ? current.pointers : [])
      next.set(item.entryIdx, item.setIdx)
      return { epoch: pointerEpoch, pointers: next }
    })
    onSelectEntry(item.entryIdx)
  }
  const drops = dropsOf(set).length ? dropsOf(set) : Array.isArray(set.drops) ? set.drops : []
  const bursts = clustersOf(set).length ? clustersOf(set) : Array.isArray(set.clusters) ? set.clusters : []

  const onProgress = ({ unitDone }) => {
    const active = useStore.getState().S.active
    if (!active) return
    if (unitDone) {
      onAdvanceUnit()
      const nextEntryIdx = useStore.getState().S.active?.cur
      if (nextEntryIdx !== entryIdx) clearPointer(nextEntryIdx)
    }
    else if (unit.length === 1) selectSet(setIdx + 1)
    else clearPointer(active.cur)
  }

  // Done ticks the set; a per-side set one side at a time, left first, so "Done, left" then
  // "Done, right" (the switch-sides pause between them is the app's own).
  const nextSide = side ? (['L', 'R'].find(k => !set.sides[k].done) || null) : null
  const complete = () => {
    if (!side) return onToggle(setIdx, onProgress)
    if (!nextSide) return ['L', 'R'].forEach((k, i) => onToggleSide(setIdx, k, i === 1 ? onProgress : undefined))
    const lastSide = ['L', 'R'].filter(k => !set.sides[k].done).length === 1
    onToggleSide(setIdx, nextSide, lastSide ? onProgress : undefined)
  }

  const openEffort = () => effortPickerSheet(effort, effortValue, value => onField(setIdx, effortField, value))
  const setLoad = k => update(s => { s.loadKind = withLoadKind(s.loadKind, entry.id, k) })
  // Plates put on for this set go on every set still to do after it too, the way a weight does.
  const openPlates = () => platePage(entryIdx, setIdx, (fn, barW) => {
    if (barW != null && barW !== base) saveExerciseBar(entry.id, barW)
    const sets = useStore.getState().S.active?.entries?.[entryIdx]?.sets || []
    sets.forEach((row, i) => { if (i === setIdx || (i > setIdx && !row.done && !isSideSet(row))) onMutateSet(i, fn) })
  }, hint)
  // A slab of the stack: for one arm at a time, both arms still to do take it, the way one
  // stack is set for the whole set.
  const setWeight = v => {
    if (!side) return onField(setIdx, 'w', v)
    onMutateSet(setIdx, row => ['L', 'R'].reduce((r, k) => (r.sides[k].done ? r : setSideField(r, k, 'w', v)), row))
  }
  const addRow = add => () => { add(); clearPointer(entryIdx) }
  const allDone = S.active.entries.length > 0 && S.active.entries.every(e => e.sets.length && e.sets.every(s => s.done))
  const curW = side ? (set.sides[nextSide || 'L']?.w || 0) : (set.w || 0)

  // Everything about the set and the exercise on one level, behind the round button beside Done:
  // the set first (what you change between sets), then how it is loaded, then the exercise. The
  // author's menu sheet, laid out as tiles.
  const backups = (entry.target?.subs || []).map(id => exOr(id)).filter(b => b && b.id !== entry.id)
  // The exercise's own rest for this session (as Workout.jsx openExerciseRest keeps it): a time,
  // no timer, or null for the default. The menu's Update routine offers to keep it.
  const ownRest = ownExerciseRest(entry.target)
  const setExerciseRest = sec => update(s => {
    const e = s.active?.entries?.[entryIdx]
    if (!e || e.id !== entry.id) return
    const { restSec: _sec, restOff: _off, ...target } = e.target || {}
    e.target = sec == null ? target : sec > 0 ? { ...target, restSec: sec } : { ...target, restOff: true }
  })
  // This set's own rest (#609), on the first row of its span like the list's set menu does.
  const setOwnSetRest = sec => update(s => {
    const e = s.active?.entries?.[entryIdx]
    const row = e && e.id === entry.id ? e.sets[setSpanAt(e.sets, setIdx)[0]] : null
    if (!row) return
    if (sec == null) delete row.restSec
    else row.restSec = Math.max(0, Math.min(REST_MAX, Math.round(sec)))
  })
  const openSetRest = () => menuSheet({
    title: t('Rest after this set'),
    tiles: true,
    items: [
      { icon: 'timer', label: t('Default ({0})', fmtRest(S.restSec)), on: ownSetRest(set) == null, onClick: () => setOwnSetRest(null) },
      { icon: 'pause', label: t('No timer'), on: ownSetRest(set) === 0, onClick: () => setOwnSetRest(0) },
      { icon: 'clock', label: t('Pick a time'), on: ownSetRest(set) > 0, onClick: () => durationSheet({
        title: t('Rest after this set'), value: ownSetRest(set) > 0 ? ownSetRest(set) : S.restSec, max: REST_MAX, off: t('No timer'),
        onDone: v => setOwnSetRest(v > 0 ? v : 0),
      }) },
    ],
  })
  const sidesOn = !!entry.target?.side
  const openOptions = () => menuSheet({
    title: exerciseNameFor(ex),
    // Title-cased like the card's own heading and the Cards layout's menu, not the stored lower case.
    titleClass: exerciseNameClass(ex),
    tiles: true,
    sections: [
      // The set's own actions, in the order the author's set menu had them.
      { title: t('Set {0}', setIdx + 1), items: [
        { icon: 'sunrise', label: isWarmupRow(set) ? t('Mark as work set') : t('Mark as warm-up'), onClick: () => onMutateSet(setIdx, toggleWarmup) },
        mode === 'reps' && { icon: 'arrowDown', label: t('Add drop set'), onClick: () => onMutateSet(setIdx, row => addDropTo(row, entry.target)) },
        mode === 'reps' && { icon: 'bolt', label: t('Add burst'), onClick: () => onMutateSet(setIdx, row => addBurstTo(row, entry.target?.intensifier?.type === 'restpause' ? entry.target.intensifier.restSec : (S.restPauseSec || 15))) },
        !isWarmupRow(set) && mode !== 'cardio' && { icon: 'gauge', label: t('Taken to failure'), sub: t('Nothing left in the tank'), on: isFailureSet(set), onClick: () => onMutateSet(setIdx, toggleFailure) },
        // Cardio rates in RPE from here, as in the list's set menu (Workout.jsx): no column to spare.
        !isWarmupRow(set) && mode === 'cardio' && { icon: 'gauge', label: t('How hard it felt'), sub: set.rpe != null ? t(EFFORT.rpe.hd) + ' ' + fmtNum(set.rpe) : t('Not rated yet'), onClick: () => effortPickerSheet('rpe', set.rpe ?? null, value => onField(setIdx, 'rpe', value), { cardio: true }) },
        // Just this set's rest, this session (#609): a long one before the top set, none after a light one.
        !editing && { icon: 'timer', label: t('Rest after this set'), sub: ownSetRest(set) == null ? t('Default ({0})', fmtRest(S.restSec)) : ownSetRest(set) === 0 ? t('No timer') : fmtRest(ownSetRest(set)), onClick: openSetRest },
        onCopySetAt && { icon: 'copy', label: t('Copy set'), onClick: () => onCopySetAt(setIdx) },
        { icon: 'trash', label: t('Delete set'), danger: true, disabled: entry.sets.length <= 1, onClick: () => onRemoveSetAt(setIdx) },
      ] },
      // How the weight goes on, in words for the gym: plates left and right (a bar, a lever's
      // horns), one stack of plates (a belt, a sled), or no plates (a pin stack, dumbbells, a cable).
      mode === 'reps' && { title: t('Plate loading'), items: [
        { icon: 'plate', label: t('Plates, left and right'), on: kind === 'pairs', onClick: () => setLoad('pairs') },
        { icon: 'plate', label: t('One stack of plates'), on: kind === 'single', onClick: () => setLoad('single') },
        { icon: 'plate', label: t('No plates'), on: kind === 'none', onClick: () => setLoad('none') },
        kind !== 'none' && { icon: 'gear', label: t('Plate loading'), onClick: () => barWeightSheet(entry.id, cfg) },
      ] },
      // The exercise's rest, one tap: the default, none, the usual times, or the wheel.
      !editing && { title: t('Rest for this exercise'), items: [
        { icon: 'timer', label: t('Default ({0})', fmtRest(S.restSec)), on: ownRest == null, onClick: () => setExerciseRest(null) },
        { icon: 'pause', label: t('No timer'), on: ownRest === 0, onClick: () => setExerciseRest(0) },
        ...[60, 90, 120, 150, 180].map(sec => ({ icon: 'clock', label: fmtRest(sec), on: ownRest === sec, onClick: () => setExerciseRest(sec) })),
        { icon: 'clock', label: t('Pick a time'), on: ownRest > 0 && ![60, 90, 120, 150, 180].includes(ownRest), onClick: () => durationSheet({
          title: t('Rest for this exercise'), value: restWheelValue(ownRest, S.restSec), max: REST_MAX, off: t('No timer'),
          onDone: v => setExerciseRest(v > 0 ? v : 0),
        }) },
      ] },
      { title: t('Exercise settings'), items: [
        // A property of the exercise, not of today: the day it came from keeps it too, so the next
        // workout starts that way (not when correcting a saved workout or logging a past one).
        mode !== 'cardio' && { icon: 'sides', label: t('Each arm on its own'), on: sidesOn, onClick: () => update(s => {
          const e = s.active?.entries?.[entryIdx]
          if (!e) return
          s.active.entries[entryIdx] = withEntrySides(e, !sidesOn)
          if (editing || s.active.backfill) return
          const r = (s.routines || []).find(x => x.id === (e.rid || s.active.routineId))
          const at = r?.ex?.findIndex(x => x.id === e.id) ?? -1
          if (at > -1) r.ex[at] = withConfigSides(r.ex[at], !sidesOn)
        }) },
        { icon: 'plus', label: t('Add set'), onClick: addRow(onAddSet) },
        { icon: 'sunrise', label: t('Add warm-up set'), onClick: addRow(onAddWarmup) },
        { icon: 'pencil', label: entry.note ? t('Edit note') : t('Add note'), onClick: () => exerciseNoteSheet(entryIdx) },
        onNoProg && { icon: 'chartLineSlash', label: t('Don’t count for progression'), sub: t('This exercise, this session only'), on: entry.noProg === true, onClick: () => onNoProg(entry.noProg !== true) },
        onProgressionSettings && { icon: 'chartLine', label: t('Progression settings'), onClick: onProgressionSettings },
        onSwap && { icon: 'swap', label: t('Swap exercise'), onClick: onSwap, disabled: busy },
        ...(onSwapBackup ? backups.map(b => ({ icon: 'swap', label: t('Swap to {0}', exerciseNameFor(b)), onClick: () => onSwapBackup(b.id), disabled: busy })) : []),
        onPairPrev && { icon: 'link', label: t('Make superset with previous'), onClick: onPairPrev },
        onPairNext && { icon: 'link', label: t('Make superset with next'), onClick: onPairNext },
        onMoveUp && { icon: 'chevronUp', label: t('Move up'), onClick: onMoveUp, disabled: busy || !canMoveUp },
        onMoveDown && { icon: 'chevronDown', label: t('Move down'), onClick: onMoveDown, disabled: busy || !canMoveDown },
        { icon: 'history', label: t('History'), onClick: () => exerciseHistorySheet(entry.id) },
        { icon: 'info', label: t('Details'), onClick: () => exerciseDetailSheet(ex) },
        routineUpdate && { icon: 'clipboard', label: t('Update routine'), sub: routineUpdate.sub, onClick: routineUpdate.run },
        onRemoveExercise && { icon: 'trash', label: t('Remove exercise'), onClick: onRemoveExercise, danger: true, disabled: busy },
      ] },
    ].filter(Boolean),
  })

  const weightOf = row => isSideSet(row) ? `${t('L')} ${row.sides.L.r} · ${t('R')} ${row.sides.R.r}` : mode === 'cardio' ? `${row.min || 0}′` : mode === 'time' ? `${row.sec || entry.target?.sec || 45}s` : `${fmtNum(row.w || 0)} × ${row.r || 0}`
  const lastLine = last?.sets?.filter(s => !isWarmupRow(s)).slice(0, 5).map(weightOf).join('   ')

  const sideHalf = k => {
    const h = set.sides[k], now = !readOnly && nextSide === k
    const change = (field, value) => onMutateSet(setIdx, row => setSideField(row, k, field, value))
    return <section className={'wf-half' + (now ? ' now' : '') + (h.done ? ' ok' : '')} data-focus-side={k}>
      <h4>{k === 'L' ? t('Left') : t('Right')}
        <button type="button" className={'wf-sidechk' + (h.done ? ' done' : '')} aria-label={k === 'L' ? t('Complete left side') : t('Complete right side')}
          disabled={readOnly && !h.done} onClick={() => onToggleSide(setIdx, k, !h.done && (set.sides.L.done || set.sides.R.done) ? onProgress : undefined)}><Icon name="check" /></button></h4>
      <BigStep small label={t('Reps')} aria="reps" value={h.r || 0} decimal={false} disabled={readOnly || h.done} onChange={v => change('r', v)} />
      {stacked ? <div className="wf-hw num">{fmtNum(h.w || 0)} {S.unit}</div>
        : <BigStep small label={t('Load ({0})', S.unit)} aria="load" value={h.w || 0} step={loadStep} onStep={stepLoad} disabled={readOnly || h.done} onChange={v => change('w', v)} />}
      {/* a side's own drops and bursts (issue #60) stay with that side */}
      {(dropsOf(h).length ? dropsOf(h) : h.drops || []).map((drop, index) => <div className="focus-extra side" key={`drop-${index}`}>
        <span>{t('Drop {0}', index + 1)}</span>
        <Stepper label={t('Load')} ariaLabel="load" value={drop.w || 0} step={loadStep} onStep={stepLoad} disabled={readOnly || h.done}
          onChange={value => onMutateSet(setIdx, row => setSideDropAt(row, k, index, { w: value }))} />
        <Stepper label={t('Reps')} ariaLabel="reps" value={drop.r || 0} step={1} decimal={false} disabled={readOnly || h.done}
          onChange={value => onMutateSet(setIdx, row => setSideDropAt(row, k, index, { r: value }))} />
      </div>)}
      {(clustersOf(h).length ? clustersOf(h) : h.clusters || []).map((burst, index) => <div className="focus-extra side" key={`burst-${index}`}>
        <span>{t('Burst {0}', index + 1)} · {burst.restSec}s</span>
        <Stepper label={t('Reps')} ariaLabel="reps" value={burst.r || 0} step={1} decimal={false} disabled={readOnly || h.done}
          onChange={value => onMutateSet(setIdx, row => setSideClusterAt(row, k, index, value))} />
      </div>)}
    </section>
  }

  let main
  if (resting) main = <RestInline />
  // Every set ticked: Finish, and a ticked set can still be unticked from beside it.
  else if (allDone && onFinish && set.done) main = <>
    <button type="button" className="hm-rb wf-untick" aria-label={t('Complete set')} onClick={complete}><Icon name="check" /></button>
    <button type="button" className="hm-go wf-go" onClick={onFinish}><span className="pc"><Icon name="flag" /></span>{t('Finish workout')}</button>
  </>
  else if (mode === 'time' && !set.done) main = <button type="button" className="hm-go wf-go" aria-label={t('Start set')} disabled={readOnly || busy}
    onClick={() => onStartTimed(setIdx, onProgress)}><span className="pc"><Icon name="play" /></span>{t('{0}s hold', set.sec || entry.target?.sec || 45)}</button>
  else main = <button type="button" className={'hm-go wf-go' + (set.done ? ' was' : '')} aria-label={t('Complete set')} disabled={locked} onClick={complete}>
    <span className="pc"><Icon name="check" /></span>{side && nextSide ? `${t('Done')} · ${t(nextSide === 'L' ? 'Left' : 'Right')}` : set.done ? t('Completed') : t('Done')}</button>

  return <div className="focus-view wf" data-testid="focus-view">
    {unit.length > 1 && <div className="focus-superset-inline">
      <Icon name="link" />
      <strong>{t('Superset:')} {unit.map(index => exerciseNameFor(exOr(S.active.entries[index].id))).join(' + ')}</strong>
      <span>{t('Round {0}', setIdx + 1)} · {t('Exercise {0} of {1}', unit.indexOf(entryIdx) + 1, unit.length)}</span>
      <Button size="xs" variant="ghost" icon="link" aria-label={t('Unpair')} onClick={onUnpair}>{t('Unpair')}</Button>
      <div className="focus-superset-nav">
        <button aria-label={t('Previous superset set')} disabled={sequenceIdx <= 0} onClick={() => selectSequence(sequenceIdx - 1)}><Icon name="chevronLeft" /></button>
        <button aria-label={t('Next superset set')} disabled={sequenceIdx < 0 || sequenceIdx >= sequence.length - 1} onClick={() => selectSequence(sequenceIdx + 1)}><Icon name="chevronRight" /></button>
      </div>
    </div>}

    <header className="focus-card-header">
      <h2 className={exerciseNameClass(ex)}>{exerciseNameFor(ex)}</h2>
      {/* The exercise's own animation beside its name (it was the big block on top of the old
          card); a tap opens the exercise with it large. Off when animations are off in Settings. */}
      {S.gifSize !== 'off' && hasWorkoutMedia(ex) && <button type="button" className="wf-pic" aria-label={t('Details')} onClick={() => exerciseDetailSheet(ex)}>
        <Media ex={ex} compact />
      </button>}
    </header>
    {(lastLine || guidance) && <div className="wf-meta">
      {lastLine && <button type="button" className="wf-last" onClick={() => exerciseHistorySheet(entry.id)}>
        <Icon name="history" /><span>{t('Last time')} <b className="num">{lastLine}</b></span></button>}
      {guidance && <button type="button" className="focus-guidance" onClick={onProgressionSettings}><Icon name="lightbulb" />{t(guidance.policyLabel)}</button>}
    </div>}
    <div className="focus-prescription">
      <PlanBadge entry={entry} mode={mode} />
      {isWarmupRow(set) && <span className="focus-badge"><Icon name="sunrise" />{t('Warm-up')}</span>}
      {isFailureSet(set) && <span className="focus-badge"><Icon name="gauge" />{t('Taken to failure')}</span>}
      {entry.noProg === true && <span className="focus-badge warning"><Icon name="pause" />{t('Not counted for progression')}{onNoProg && <button type="button" className="focus-badge-action" onClick={() => onNoProg(false)}>{t('Undo')}</button>}</span>}
    </div>
    {(entry.target?.note || pinnedNote || entry.note) && <div className="wf-notes">
      {entry.target?.note && <div className="focus-note">{entry.target.note}</div>}
      {pinnedNote && <div className="focus-note pinned"><Icon name="flag" />{t('From {0}:', fmtDate(pinnedNote.d, true))} {pinnedNote.note}</div>}
      {entry.note && <div className="focus-note">{entry.note}</div>}
    </div>}

    {/* What is on the machine. A lever machine is asked once: plates or a pin stack. */}
    {asks ? <div className="wf-ask" role="group" aria-label={t('How is it loaded?')}>
      <p>{t('How is it loaded?')}</p>
      <div>
        <button type="button" onClick={() => setLoad('pairs')}><span className="wf-askpic"><Rig kind="lever" L={[20, 10]} R={[20, 10]} H={120} /></span><span>{t('With plates')}</span></button>
        <button type="button" onClick={() => setLoad('none')}><span className="wf-askpic"><Stack values={[5, 10, 15, 20, 25]} value={15} unit="" /></span><span>{t('With a pin stack')}</span></button>
      </div>
    </div> : plates ? <button type="button" className="wf-rig" aria-label={t('Plates')} disabled={readOnly} onClick={openPlates}>
      <Rig kind={bar ? 'bar' : 'lever'} L={plates.L} R={plates.R} unit={S.unit} H={150} />
      <span className="wf-cap focus-badge plate num">{plates.L.join() === plates.R.join()
        ? t('{0} per side', plates.L.length ? plates.L.map(fmtPlate).join(' + ') : '0') : `${t('Left')} ${plates.L.map(fmtPlate).join(' + ') || 0} · ${t('Right')} ${plates.R.map(fmtPlate).join(' + ') || 0}`}
        {bar && ' · ' + (base > 0 ? t('Bar {0}', fmtPlate(base)) : t('No bar'))}
        {/* a weight the plates you own cannot make: say what is missing rather than draw it wrong */}
        {(() => {
          const short = Math.round(((set.w || 0) - base - [...plates.L, ...plates.R].reduce((s, p) => s + p, 0)) * 100) / 100
          return short > 0 ? <> · <span className="short">{t('{0} short', fmtNum(short) + ' ' + S.unit)}</span></> : null
        })()}</span>
    </button> : stacked ? <div className="wf-rig">
      <Stack values={stackWindow(curW, loadStep, stackOf(S, entry.id))} value={curW} unit={S.unit} onPick={v => !readOnly && setWeight(v)} />
    </div> : <div className="wf-rig empty" />}

    {locked && <p className="focus-lock-note" role="status">{t('Complete set {0} to edit this one.', firstOpenSet + 1)}</p>}

    <div data-testid="focus-set" className={'wf-set ' + (set.done ? 'complete ' : '') + (locked ? 'locked' : '')}>
      {side ? <div className="wf-halves">{sideHalf('L')}{sideHalf('R')}</div> : mode === 'cardio' ? <div className="wf-cardio">
        <Stepper label={t('Duration (min)')} ariaLabel="duration" value={set.min || 0} step={1} decimal={false} disabled={readOnly}
          onChange={value => onField(setIdx, 'min', value)} />
        {/* Stored in km/h, shown and typed in the profile's speed unit, as on every other
            cardio input (lib/speed.js). */}
        <Stepper label={speedUnit === 'mph' ? t('Speed (mph)') : t('Speed (km/h)')} ariaLabel="speed" value={toSpeed(set.speed || 0, speedUnit)} step={0.5} disabled={readOnly}
          onChange={value => onField(setIdx, 'speed', fromSpeed(value, speedUnit))} />
        {(inclineFits(ex) || entry.sets.some(hasIncline)) && <Stepper label={t('Incline (%)')} ariaLabel="incline" value={set.incline || 0} step={INCLINE_STEP} max={INCLINE_MAX} disabled={readOnly}
          onChange={value => onField(setIdx, 'incline', clampIncline(value))} />}
      </div> : <div className={'wf-vals' + (plates || stacked ? '' : ' rows')}>
        {/* The weight: set on the drawing for a bar, a lever or a stack, so the number is just
            read here (on a bar a tap opens the plates); stepped − and + for the rest (dumbbells,
            a belt, a band), and then weight and reps each get a row of their own. */}
        <div className="wf-v">
          {plates ? <button type="button" className="wf-big wide num" disabled={readOnly} onClick={openPlates} aria-label={t('Plates')}>{fmtNum(set.w || 0)}</button>
            : stacked ? <b className="wf-big wide num">{fmtNum(set.w || 0)}</b>
              : <BigStep label={t('Load ({0})', S.unit)} aria="load" value={set.w || 0} step={loadStep} onStep={stepLoad} disabled={readOnly} onChange={v => onField(setIdx, 'w', v)} />}
          <small>{S.unit}</small>
        </div>
        {mode === 'time' ? <div className="wf-v"><b className="wf-big num">{set.sec || entry.target?.sec || 45}</b><small>{t('sec')}</small></div>
          : <div className="wf-v"><BigStep label={t('Reps')} aria="reps" value={set.r || 0} decimal={false} disabled={readOnly} onChange={v => onField(setIdx, 'r', v)} /><small>{t('Reps')}</small></div>}
      </div>}
      {(drops.length > 0 || bursts.length > 0) && <div className="focus-extras">
        {drops.map((drop, index) => <div className="focus-extra" key={`drop-${index}`}>
          <span>{t('Drop {0}', index + 1)}</span>
          <Stepper label={t('Load')} ariaLabel="load" value={drop.w || 0} step={loadStep} onStep={stepLoad} disabled={readOnly}
            onChange={value => onMutateSet(setIdx, row => setDropAt(row, index, { w: value }))} />
          <Stepper label={t('Reps')} ariaLabel="reps" value={drop.r || 0} step={1} decimal={false} disabled={readOnly}
            onChange={value => onMutateSet(setIdx, row => setDropAt(row, index, { r: value }))} />
        </div>)}
        {bursts.map((burst, index) => <div className="focus-extra" key={`burst-${index}`}>
          <span>{t('Burst {0}', index + 1)}</span>
          <Stepper label={t('Reps')} ariaLabel="reps" value={burst.r || 0} step={1} decimal={false} disabled={readOnly}
            onChange={value => onMutateSet(setIdx, row => {
              const delta = (Number(value) || 0) - (clustersOf(row)[index]?.r ?? row.clusters?.[index]?.r ?? 0)
              return { ...setClusterAt(row, index, { r: value }), r: Math.max(0, (row.r || 0) + delta) }
            })} />
          <span className="dim small">{burst.restSec}s</span>
        </div>)}
      </div>}
      {mode === 'reps' && effortField && <button className={'effcell focus-effort' + (effortValue == null ? ' is-empty' : '')}
        style={effortTint ? { color: effortTint, borderColor: effortTint, background: `color-mix(in srgb, ${effortTint} 20%, var(--surface-2))` } : undefined}
        aria-label={t(EFFORT[effort].hd)} disabled={readOnly} onClick={openEffort}>{effortValue == null ? t(EFFORT[effort].hd) : fmtNum(effortValue)}</button>}
    </div>

    <div className="focus-dots wf-sets">
      {entry.sets.map((row, index) => <button key={index} type="button" aria-label={t('Set {0}', index + 1)}
        className={(index === setIdx ? 'active ' : '') + (row.done ? 'done' : '')} onClick={() => selectSet(index)}>
        <small>{row.done && <Icon name="check" />}{isWarmupRow(row) ? t('Warm-up') : t('Set {0}', index + 1)}</small>
        <span className="num">{weightOf(row)}</span>
      </button>)}
      <button type="button" className="add" aria-label={t('Add set')} onClick={addRow(onAddSet)}><Icon name="plus" /></button>
    </div>

    <div className={'wf-act' + (resting ? ' resting' : '')}>
      {!resting && <button type="button" className="hm-rb wf-opt" aria-label={t('More')} onClick={openOptions}><Icon name="slider" /></button>}
      {main}
    </div>
  </div>
}

