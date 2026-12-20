import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import Icon from '../components/Icon.jsx'
import { t, tn, dateLocale } from '../lib/i18n.js'
import { exCount, fmtDate, todayISO, uid } from '../lib/format.js'
import { exerciseNameFor } from '../lib/i18n-core.js'
import { exOr } from '../lib/exercises.js'
import { glyphOf, DEFAULT_GLYPH } from '../lib/glyphs.js'
import { programsOf, looseDays, addProgram, addDayToProgram, activateProgram, moveDayToProgram, setProgramDays, duplicateProgram, placeCopyNextTo } from '../lib/programs.js'
import { REST, scheduleModeOf } from '../lib/rotation.js'
import { queueOf } from '../lib/queue.js'
import { effectiveRoutineIds, workoutDay } from '../lib/history.js'
import { cycleOf, slotOf, slotDate, moveCycleDay, arrangeCycle, activateCycle, settleCycle, daysBetween, weekOf, WEEK } from '../lib/cycle.js'
import { addDays } from '../lib/cycle-core.js'
import { DAY_PALETTE, routineColor, setRoutineColor } from '../lib/day-colors.js'
import { exerciseSummary } from '../lib/home-calendar.js'
import { copyRoutine } from '../lib/routines.js'
import { dayOverrideSheet, menuSheet, confirmSheet, starterPlanSheet, exportPlanFile, printWholePlan, importPlanFile, planHasRoutines } from '../sheets.jsx'
import './home.css'
import './plan.css'

// Plan (fork redesign, mockup https://claude.ai/artifact/FCaFEtFUnkTXi7k421BS9i): every program as
// a chip; the one shown as a dial of its round of days (lib/cycle.js), dated, with today under the
// hand. A day is dragged round the dial to another date (onto a taken one, the two swap); the
// round can be spread evenly, put day after day, or shifted a day; its length is any number from
// 3 to 28. Under it the next two weeks by date and the program's days with their exercises.

const weekdayShort = iso => new Intl.DateTimeFormat(dateLocale(), { weekday: 'short' }).format(new Date(iso + 'T12:00:00')).replace('.', '')
const relDay = (iso, today) => {
  const n = daysBetween(today, iso)
  try { return new Intl.RelativeTimeFormat(dateLocale(), { numeric: 'auto' }).format(n, 'day') } catch { return fmtDate(iso, true) }
}
const repsOf = e => (e.reps ? (e.repsMin && e.repsMin !== e.reps ? `${e.repsMin}–${e.reps}` : String(e.reps)) : e.sec ? `${e.sec} s` : '')

// A program chip held this long, or tapped twice within this, makes that program the one that runs
const HOLD_MS = 500, TWICE_MS = 400

// A glyph with a dark rim under it, readable on the pastel: two copies of the icon stacked
const Halo = ({ name }) => <span className="i2 halo"><Icon name={name} className="h" /><Icon name={name} className="f" /></span>

/* ---------------- the dial ---------------- */
function Dial({ S, p, today, running, kept, shift, setShift, onMove }) {
  const c = cycleOf(S, p.id, today)
  const L = c.length
  const box = useRef(null)
  // Measured before the first paint (the dial draws nothing until then), so no day slides at load
  const [D, setD] = useState(null)
  const [drag, setDrag] = useState(null)      // { index, deg, slot }
  const [sel, setSel] = useState(null)
  // Which week the dial shows (the page holds it, its tools change that week): 0 the one holding
  // today, 1 the next, -1 the one before. Every date on the dial is read from `ref`, a day of that
  // week; today's hand shows on this one only.
  const ref = addDays(today, shift * L)
  // Fork (owner, 20.12.2026): of a program that runs or ran (`kept`), a day already past is as it
  // went: it does not move, and nothing moves onto it
  const fixed = iso => kept && iso < today
  const start = useRef(null)
  useLayoutEffect(() => {
    const el = box.current?.parentElement
    if (!el) return
    const fit = () => setD(Math.max(250, Math.min(320, el.clientWidth - 24)))
    const ro = new ResizeObserver(fit); ro.observe(el); fit()
    return () => ro.disconnect()
  }, [])
  const R = D / 2 - 32
  const at = (i, n = L) => { const a = (-90 + i * 360 / n) * Math.PI / 180; return [D / 2 + R * Math.cos(a), D / 2 + R * Math.sin(a)] }
  const tdx = shift === 0 ? slotOf(c, today) : -1
  // The week as it went (lib/cycle-core.js weekOf): what was trained on its date, on a day off
  // too; the days still open take the workouts not done yet, in the program's order; a day past
  // and open is missed. A program shown and not running is its plan as it stands.
  const beadsOf = w => w.flatMap(day => day.items.map((it, j) => ({ ...it, at: day.at, iso: day.iso, j, key: it.entry != null ? 'e' + it.entry : 'd' + day.at + '-' + j })))
  const beads = beadsOf(weekOf(S, c, ref, today, running))
  const first = slotDate(c, 0, ref), last = slotDate(c, L - 1, ref)
  // The next workout: the first still to do this week, else the first of the next one
  const next = running && shift >= 0
    ? beads.find(b => b.state === 'plan' && b.iso >= today) || (shift === 0 ? beadsOf(weekOf(S, c, addDays(ref, L), today, running)).find(b => b.state === 'plan') : null)
    : null
  const pickKey = drag ? 'e' + drag.index : sel && beads.some(b => b.key === sel) ? sel : null
  const shown = pickKey ? beads.find(b => b.key === pickKey) : next || beads.find(b => b.state === 'plan') || beads[0]

  // Finger on a day: it follows the angle, the nearest day of the round lights, release drops it there
  const angleOf = e => {
    const r = box.current.getBoundingClientRect()
    const deg = (Math.atan2(e.clientY - r.top - D / 2, e.clientX - r.left - D / 2) * 180 / Math.PI + 90 + 360) % 360
    return { deg, slot: Math.round(deg / (360 / L)) % L }
  }
  // A planned or a missed day moves (its day of the program's week); a workout done is a fact and only picks
  const down = (e, b) => { start.current = { x: e.clientX, y: e.clientY, index: fixed(b.iso) ? null : b.entry, key: b.key, moved: false }; e.currentTarget.setPointerCapture?.(e.pointerId) }
  const move = e => {
    const s = start.current
    if (!s || s.index == null) return
    if (!s.moved && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 6) return
    s.moved = true
    const a = angleOf(e)
    setDrag(d => { if (d?.slot !== a.slot && navigator.vibrate) navigator.vibrate(4); return { index: s.index, ...a } })
  }
  const up = () => {
    const s = start.current
    start.current = null
    if (!s) return
    if (s.moved && drag) { if (!fixed(slotDate(c, drag.slot, ref))) onMove(s.index, drag.slot) }
    else setSel(s.key)
    setDrag(null)
  }

  // Days of rest between the days with something on them, written inside the ring between them
  const days = [...new Set(beads.map(b => b.at))].sort((a, b) => a - b)
  const gaps = days.map((d, j) => {
    const nx = days[(j + 1) % days.length]
    const g = ((nx - d + L) % L || L) - 1
    if (g <= 0 || days.length < 2) return null
    const a = (-90 + (d + (g + 1) / 2) * 360 / L) * Math.PI / 180, r = R - 46
    return <text key={j} className="pl-gap" x={D / 2 + r * Math.cos(a)} y={D / 2 + r * Math.sin(a)}>{t('{0} off', g)}</text>
  })
  // Dragging: the date under the finger; otherwise the date of the bead picked
  const shownDate = !shown ? null : drag ? slotDate(c, drag.slot, ref) : shown.iso
  const shownRoutine = shown && (S.routines.find(r => r.id === shown.id) || (shown.state === 'done' ? { name: t('Workout') } : null))
  const roundName = shift === 0 ? t('This week') : shift === 1 ? t('Next week') : shift === -1 ? t('Previous week') : null

  const rounds = <div className="pl-rounds">
    <button onClick={() => setShift(v => v - 1)} aria-label={t('Previous week')}><Icon name="chevronLeft" /></button>
    <button className="nm" onClick={() => setShift(0)} disabled={shift === 0} key={shift}>
      {roundName && <b>{roundName}</b>}<span>{fmtDate(first)} – {fmtDate(last)}</span>
    </button>
    <button onClick={() => setShift(v => v + 1)} aria-label={t('Next week')}><Icon name="chevronRight" /></button>
  </div>
  if (!D) return <>{rounds}<div className="pl-face" ref={box} style={{ width: '100%', height: 300 }} /></>
  return <>{rounds}<div className="pl-face" ref={box} style={{ width: D, height: D }} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
    <svg><circle className="pl-track" cx={D / 2} cy={D / 2} r={R} />{gaps}</svg>
    {Array.from({ length: L }, (_, i) => {
      const iso = slotDate(c, i, ref), [x, y] = at(i)
      return <div key={'s' + i} className={'pl-slot' + (i === tdx ? ' today' : '') + (iso < today ? ' past' : '') + (drag?.slot === i ? ' hot' : '')}
        style={{ transform: `translate(${x}px,${y}px)` }}>
        <b>{+iso.slice(8)}</b><small>{weekdayShort(iso)}</small>
      </div>
    })}
    {tdx >= 0 && <div className="pl-hand" style={{ '--hr': (R - 50) + 'px', transform: `rotate(${tdx * 360 / L}deg)` }} />}
    {beads.map(b => {
      const r = S.routines.find(x => x.id === b.id)
      if (!r && b.state !== 'done') return null
      const dragging = b.entry != null && drag?.index === b.entry
      // a second workout on one date sits inside the first
      const rr = R - b.j * 40
      let x, y
      if (dragging) { const a = (drag.deg - 90) * Math.PI / 180; x = D / 2 + R * Math.cos(a); y = D / 2 + R * Math.sin(a) }
      else { const a = (-90 + b.at * 360 / L) * Math.PI / 180; x = D / 2 + rr * Math.cos(a); y = D / 2 + rr * Math.sin(a) }
      const isNext = next && next.key === b.key && next.iso === b.iso
      const cls = 'pl-bead ' + (b.state === 'done' ? 'done' : b.state === 'missed' ? 'missed' : isNext ? 'next' : 'later') + (b.j ? ' inner' : '')
        + (shown?.key === b.key && !drag ? ' sel' : '') + (dragging ? ' drag' : '')
      const glyph = r ? glyphOf(r.emoji) : 'dumbbell'
      return <button key={b.key} className={cls} style={{ '--dc': r ? routineColor(S, r.id) : 'var(--surface-3)', transform: `translate(${x}px,${y}px)${dragging ? ' scale(1.08)' : ''}` }}
        onPointerDown={e => down(e, b)}
        aria-label={[r ? r.name : t('Workout'), fmtDate(b.iso, true), b.state === 'done' ? t('Done') : b.state === 'missed' ? t('Missed') : t('Drag it to another day')].join(', ')}
        onKeyDown={e => {
          if (b.entry == null || fixed(b.iso) || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return
          e.preventDefault()
          const to = (b.at + (e.key === 'ArrowRight' ? 1 : -1) + L) % L
          if (!fixed(slotDate(c, to, ref))) onMove(b.entry, to)
        }}>
        {b.state === 'done' || isNext ? <Icon name={glyph} /> : <Halo name={glyph} />}
        <small>{+b.iso.slice(8)}</small>
      </button>
    })}
    <div className="pl-center" style={{ width: D - 170, height: D - 170 }}>
      {shownRoutine && <div key={(drag ? 'd' : 's') + shown.key + shownDate}>
        <div className="k">{drag ? t('Move') : shown.state === 'done' ? t('Done') : shown.state === 'missed' ? t('Missed') : relDay(shownDate, today)}</div>
        <div className="tt">{shownRoutine.name}</div>
        <div className={'s' + (drag ? ' to' : '')}>{drag ? t('to {0}', fmtDate(shownDate, true)) : fmtDate(shownDate, true)}</div>
      </div>}
    </div>
  </div></>
}

/* ---------------- the page ---------------- */
export default function PlanDial() {
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const today = todayISO()
  const fallback = t('My program')
  const programs = programsOf(S, fallback)
  const activeId = programs.find(p => p.active)?.id || null
  const [shownId, setShownId] = useState(null)
  // The week on the dial, 0 the one holding today (its tools change that week)
  const [shift, setShift] = useState(0)
  const p = programs.find(x => x.id === shownId) || programs.find(x => x.active) || programs[0]
  const fileRef = useRef(null)
  const mode = scheduleModeOf(S)
  const running = !!p && p.id === activeId && mode === 'cycle'
  // a program running, or one that ran on dates already past: those dates keep it as it was
  const kept = running || !!(p && S.cycles?.[p.id]?.from)
  const coachWeek = !!queueOf(S) && !queueOf(S).rotationId
  // A circle saved before the week (a length of its own, a start mid-week) is written back as the
  // week it is read as, so the server and the other devices read the same days
  const saved = S.cycles
  useEffect(() => {
    if (!saved) return
    const stale = Object.keys(saved).filter(id => { const was = saved[id]; return was && (was.length !== WEEK || JSON.stringify(was) !== JSON.stringify(cycleOf(S, id, today))) })
    if (stale.length) update(s => { stale.forEach(id => settleCycle(s, id, today)) })
  }, [saved])
  const routineOf = id => S.routines.find(r => r.id === id)

  const pickFile = ev => { const f = ev.target.files[0]; ev.target.value = ''; if (f) importPlanFile(f) }
  const newProgram = () => menuSheet({
    title: t('New program'),
    items: [
      { icon: 'plus', label: t('Blank'), sub: t('Name and days you add yourself'), onClick: () => { let id = null; update(s => { id = addProgram(s, { name: t('New program') }, fallback) }); nav('/plan/p/' + id) } },
      p && { icon: 'copy', label: t('Copy of this one'), sub: p.name, onClick: () => { let id = null; update(s => { id = duplicateProgram(s, p.id, t('Copy'), fallback) }); if (id) setShownId(id) } },
      { icon: 'clipboard', label: t('Load starter plan'), onClick: starterPlanSheet },
      { icon: 'download', label: t('Import a plan file'), onClick: () => fileRef.current?.click() },
    ].filter(Boolean),
  })
  const programMenu = () => {
    const has = planHasRoutines(S)
    menuSheet({
      title: p.name,
      items: [
        { icon: 'pencil', label: t('Open program'), sub: t('Name, order of days, delete'), onClick: () => nav('/plan/p/' + p.id) },
        { icon: 'share', label: t('Export plan file'), disabled: !has, onClick: exportPlanFile },
        { icon: 'note', label: t('Print / Save as PDF'), disabled: !has, onClick: printWholePlan },
      ].filter(Boolean),
    })
  }
  const start = () => {
    const go = () => update(s => activateCycle(s, p.id, today))
    if (coachWeek) confirmSheet({ title: t('Start this program'), message: t('A coach runs this week. Starting the program replaces it.'), confirmText: t('Start'), onConfirm: go })
    else go()
  }
  // Fork (owner, 20.12.2026: "one tap to look, hold it or tap twice and it is the one"): a tap on a
  // chip shows the program; held, or tapped twice, it is the program that runs, and Home and the
  // reminders follow it. A program with no days yet only shows; a coach's week asks first; with
  // days in order (Settings) the program runs in order. Undo puts back the program before, as it
  // was. The dates already past keep the program that ran on them (lib/cycle-core.js cycleIdsOn).
  const view = x => { setShownId(x.id); setShift(0) }
  const choose = x => {
    view(x)
    const has = x.days.some(d => d !== REST && routineOf(d))
    if (x.id === activeId || !has) return
    const keys = ['scheduleMode', 'activeProgramId', 'rotation', 'queue', 'cycles', 'programs', 'dayPlan']
    const was = JSON.parse(JSON.stringify(Object.fromEntries(keys.filter(k => S[k] !== undefined).map(k => [k, S[k]]))))
    const inOrder = S.scheduleMode === 'rotation' && !coachWeek
    const go = () => {
      update(s => { if (inOrder) activateProgram(s, x.id, today, Date.now(), fallback); else activateCycle(s, x.id, today) })
      useUI.getState().toast(t('“{0}” runs now.', x.name), { action: t('Undo'), onAction: () => update(s => { keys.forEach(k => { if (k in was) s[k] = was[k]; else delete s[k] }) }) })
    }
    if (coachWeek) confirmSheet({ title: t('Start this program'), message: t('A coach runs this week. Starting the program replaces it.'), confirmText: t('Start'), onConfirm: go })
    else go()
  }
  // Held for HOLD_MS (a finger that slides, as the chips scroll, lets go of it), or a second tap
  // within TWICE_MS of the first on the same chip
  const press = useRef(null), lastTap = useRef({ id: null, at: 0 })
  const chipDown = (e, x) => {
    clearTimeout(press.current?.timer)
    const p0 = { x: e.clientX, y: e.clientY, id: x.id, held: false }
    p0.timer = setTimeout(() => { p0.held = true; navigator.vibrate?.(12); choose(x) }, HOLD_MS)
    press.current = p0
  }
  const chipLet = () => clearTimeout(press.current?.timer)
  const chipMove = e => { const p0 = press.current; if (p0 && Math.hypot(e.clientX - p0.x, e.clientY - p0.y) > 8) chipLet() }
  const chipTap = x => {
    chipLet()
    if (press.current?.held && press.current.id === x.id) { press.current = null; return }
    const now = Date.now(), twice = lastTap.current.id === x.id && now - lastTap.current.at < TWICE_MS
    lastTap.current = { id: x.id, at: twice ? 0 : now }
    if (twice) choose(x)
    else view(x)
  }
  // Fork (owner, 20.12.2026): a change to the week of a running program asks which weeks it is
  // for, the one on the dial only or that one and every one after it; the weeks already past and
  // this week's days already past stay as they went (lib/cycle.js changeWeek)
  const ref = addDays(today, shift * WEEK)
  const askWeeks = apply => {
    if (!kept) { update(s => apply(s, null)); return }
    const c0 = cycleOf(S, p.id, today)
    const first = slotDate(c0, 0, ref), last = slotDate(c0, WEEK - 1, ref)
    const opts = scope => ({ week: ref, today, scope })
    // the toast of a program just picked would sit over the sheet's first choice
    useUI.getState().dismissToast()
    menuSheet({
      title: t('Which weeks to change?'),
      subtitle: t('Weeks already past stay as they went.'),
      items: [
        { icon: 'calendar', label: t('Only this week'), sub: fmtDate(first) + ' – ' + fmtDate(last), onClick: () => update(s => apply(s, opts('week'))) },
        { icon: 'repeat', label: t('This week and all after it'), sub: t('From {0} on', fmtDate(first < today ? today : first)), onClick: () => update(s => apply(s, opts('on'))) },
      ],
    })
  }
  const moveDay = (index, slot) => askWeeks((s, o) => moveCycleDay(s, p.id, index, slot, ref, o || undefined))
  const arrange = kind => askWeeks((s, o) => arrangeCycle(s, p.id, kind, ref, o || undefined))
  const newDay = () => {
    const n = p.days.filter(d => d !== REST).length
    const routine = { id: uid(), name: t('Day {0}', n + 1), emoji: p.emoji || DEFAULT_GLYPH, ex: [] }
    update(s => { s.routines.push(routine); addDayToProgram(s, p.id, routine.id, today, Date.now(), fallback) })
    nav('/plan/r/' + routine.id)
  }
  const addMenu = () => {
    const elsewhere = [
      ...programs.filter(x => x.id !== p.id).flatMap(x => x.days.filter(d => d !== REST).map(d => ({ dayId: d, from: x.name }))),
      ...looseDays(S, fallback).map(d => ({ dayId: d, from: null })),
    ]
    menuSheet({
      title: t('Add to “{0}”', p.name),
      sections: [
        { items: [{ icon: 'plus', label: t('New day'), sub: t('Empty, ready for its exercises'), onClick: newDay }] },
        elsewhere.length > 0 && { title: t('Move a day here'), items: elsewhere.map(({ dayId, from }) => ({
          icon: glyphOf(routineOf(dayId)?.emoji), label: routineOf(dayId)?.name ?? dayId,
          sub: from ? t('From “{0}”', from) : t('Outside programs'),
          onClick: () => update(s => moveDayToProgram(s, dayId, p.id, today, Date.now(), fallback)),
        })) },
      ].filter(Boolean),
    })
  }
  const dayMenu = id => {
    const r = routineOf(id)
    menuSheet({
      title: r.name,
      items: [
        { icon: 'pencil', label: t('Edit'), onClick: () => nav('/plan/r/' + id) },
        { icon: 'palette', label: t('Day colour'), onClick: () => colorSheet(id) },
        { icon: 'copy', label: t('Copy'), onClick: () => { const copy = copyRoutine(r, t('Copy')); update(s => { s.routines.push(copy); placeCopyNextTo(s, id, copy.id, today, Date.now(), fallback) }) } },
        programs.length > 1 && { icon: 'folder', label: t('Move “{0}” to', r.name), onClick: () => menuSheet({
          title: t('Move “{0}” to', r.name),
          items: programs.filter(x => x.id !== p.id).map(x => ({ icon: glyphOf(x.emoji), label: x.name, onClick: () => update(s => moveDayToProgram(s, id, x.id, today, Date.now(), fallback)) })),
        }) },
        { icon: 'trash', label: t('Remove from program'), sub: t('The day stays, outside programs. Logged workouts stay in your history.'), danger: true,
          onClick: () => update(s => setProgramDays(s, p.id, p.days.filter(d => d !== id), today, Date.now(), fallback)) },
      ].filter(Boolean),
    })
  }
  const colorSheet = id => useUI.getState().openSheet(close => <ColorPick id={id} close={close} />)

  if (!p) return <div className="home narrow pl">
    <div className="pl-empty">
      <span className="gl"><Icon name="clipboard" /></span>
      <b>{t('No programs yet.')}</b>
      <span>{t('Make a program of your own, or grab the starter plan to get going.')}</span>
      <div className="row2">
        <button className="hm-go light" onClick={() => { let id = null; update(s => { id = addProgram(s, { name: t('New program') }, fallback) }); nav('/plan/p/' + id) }}><span className="pc"><Icon name="plus" /></span>{t('New program')}</button>
        <button className="hm-ghost" onClick={starterPlanSheet}>{t('Load starter plan')}</button>
      </div>
    </div>
  </div>

  const c = cycleOf(S, p.id, today)
  const sessions = p.days.filter(d => d !== REST && routineOf(d))
  const cards = [...new Set(sessions)]
  // The next two weeks: the plan as the app reads it for the running program, the circle's
  // preview for any other one
  const strip = Array.from({ length: 14 }, (_, i) => addDays(today, i)).map(iso => {
    const ids = running ? effectiveRoutineIds(S, iso, today) : c.days.filter(d => d.at === slotOf(c, iso)).map(d => d.id)
    return { iso, id: ids.find(x => routineOf(x)) || null }
  })
  // the program's workouts trained this week, whichever days they fell on
  const done = running ? Math.min(c.days.length, weekOf(S, c, today, today).flatMap(d => d.items).filter(x => x.state === 'done' && c.days.some(e => e.id === x.id)).length) : 0

  return <div className="home narrow pl">
    <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={pickFile} />
    <div className="pl-chips" role="tablist" aria-label={t('Programs')}>
      {programs.map(x => <button key={x.id} role="tab" aria-selected={x.id === p.id} className={'pl-chip' + (x.id === p.id ? ' on' : '')}
        onPointerDown={e => chipDown(e, x)} onPointerMove={chipMove} onPointerUp={chipLet} onPointerLeave={chipLet} onPointerCancel={chipLet}
        onContextMenu={e => e.preventDefault()} onClick={() => chipTap(x)}>
        <span className="pl-dots">{[...new Set(x.days.filter(d => d !== REST && routineOf(d)))].slice(0, 3).map(d => <i key={d} style={{ '--dc': routineColor(S, d) }} />)}</span>
        {x.name}{x.active && <span className="run" aria-label={t('Running now')} />}
      </button>)}
      <button className="pl-chip add" onClick={newProgram} aria-label={t('New program')}><Icon name="plus" /></button>
    </div>

    <section className={'pl-dial' + (p.id === activeId ? '' : ' idle')}>
      <div className="pl-dh">
        <div><b>{p.name}</b><span>{p.id === activeId ? t('Running now') : t('Not running')}</span></div>
        <button className="more" onClick={programMenu} aria-label={t('Program')}><Icon name="more" /></button>
      </div>
      {sessions.length > 0 ? <>
        <div className="pl-lenhint">{tn('{0} workout', '{0} workouts', c.days.length)} · {tn('{0} day of rest', '{0} days of rest', Math.max(0, WEEK - new Set(c.days.map(d => d.at)).size))}</div>
        <Dial key={p.id} S={S} p={p} today={today} running={running} kept={kept} shift={shift} setShift={setShift} onMove={moveDay} />
        {kept && slotDate(c, WEEK - 1, ref) < today
          ? <div className="pl-over">{t('This week is over and stays as it went.')}</div>
          : <div className="pl-tools">
              {[['even', 'target', t('Evenly')], ['row', 'list', t('In a row')], ['earlier', 'chevronLeft', t('Earlier')], ['later', 'chevronRight', t('Later')]].map(([k, icon, label]) =>
                <button key={k} onClick={() => arrange(k)}><Icon name={icon} />{label}</button>)}
            </div>}
      </> : <div className="pl-none">{t('No days yet. Add the first one and give it its exercises.')}</div>}
      <div className="pl-foot">
        {running
          ? <><span className="note">{done ? t('{0} of {1} done this week.', done, c.days.length) : t('Nothing done this week yet.')}</span>
              <button className="pl-btn" onClick={addMenu}><Icon name="plus" />{t('Day')}</button></>
          : p.id === activeId && mode === 'rotation'
            ? <><span className="note">{t('Days run in order now, without dates.')}</span><button className="pl-btn" onClick={start}><Icon name="calendar" />{t('Put on dates')}</button></>
            : <><span className="note">{coachWeek ? t('A coach runs this week. Starting the program replaces it.') : t('Hold its tab or tap it twice to run it.')}</span>
                <button className="pl-btn" onClick={start} disabled={!sessions.length}><Icon name="play" />{t('Start')}</button></>}
      </div>
    </section>

    <section className="pl-blk">
      <div className="pl-bh"><span>{t('Next two weeks')}</span><span>{fmtDate(strip[0].iso)} – {fmtDate(strip[13].iso)}</span></div>
      <div className="pl-strip">
        {strip.map(({ iso, id }) => <button key={iso} className={'pl-dt' + (iso === today ? ' today' : '')} onClick={() => running && dayOverrideSheet(iso)} aria-label={fmtDate(iso, true) + (id ? ', ' + routineOf(id).name : ', ' + t('Rest'))}>
          <small>{weekdayShort(iso)}</small><b>{+iso.slice(8)}</b>
          {/* keyed by what is on the day, so a day that changes pops in again */}
          {id ? <span key={id} className="g" style={{ '--dc': routineColor(S, id) }}><Icon name={glyphOf(routineOf(id).emoji)} /></span> : <span key="rest" className="g rest"><Icon name="moon" /></span>}
        </button>)}
      </div>
    </section>

    <div className="pl-cards" key={p.id}>
      {cards.map((id, i) => <DayCardPlan key={id} S={S} r={routineOf(id)} index={i} total={cards.length} onMenu={() => dayMenu(id)}
        onEdit={() => nav('/plan/r/' + id)} onAdd={() => nav('/plan/r/' + id, { state: { addExercise: true } })} />)}
    </div>

    {looseDays(S, fallback).length > 0 && <section className="pl-blk loose">
      <div className="pl-bh"><span>{t('Outside programs')}</span></div>
      {looseDays(S, fallback).map(id => <div key={id} className="pl-loose">
        <button className="gx" style={{ '--dc': routineColor(S, id) }} onClick={() => nav('/plan/r/' + id)} aria-label={routineOf(id)?.name}><Icon name={glyphOf(routineOf(id)?.emoji)} /></button>
        <button className="tx" onClick={() => nav('/plan/r/' + id)}><b>{routineOf(id)?.name}</b><span>{exCount((routineOf(id)?.ex || []).length)}</span></button>
        <button className="pl-btn ghost" onClick={() => menuSheet({ title: t('Move {0} to a program', routineOf(id)?.name ?? ''), items: programs.map(x => ({ icon: glyphOf(x.emoji), label: x.name, onClick: () => update(s => moveDayToProgram(s, id, x.id, today, Date.now(), fallback)) })) })}>{t('To a program')}</button>
      </div>)}
    </section>}
  </div>
}

function DayCardPlan({ S, r, index, total, onMenu, onEdit, onAdd }) {
  const [open, setOpen] = useState(false)
  const ex = r.ex || []
  const sets = ex.reduce((n, e) => n + (Number(e.sets) || 0), 0)
  return <article className={'pl-card' + (open ? ' open' : '')} style={{ '--dc': routineColor(S, r.id) }}>
    <div className="hd">
      <span className="gl"><Icon name={glyphOf(r.emoji)} /></span>
      <div><div className="k">{t('Day {0} of {1}', index + 1, total)}</div><div className="ttl">{r.name}</div></div>
      <button className="more" onClick={onMenu} aria-label={t('Edit')}><Icon name="more" /></button>
    </div>
    <div className="meta">{exCount(ex.length)}{sets ? ' · ' + tn('{0} set', '{0} sets', sets) : ''}</div>
    <div className="exs">
      {ex.map((e, j) => <button key={j} className={'ex' + (j >= 5 && !open ? ' hide' : '')} onClick={onEdit}>
        <span className="no">{j + 1}</span>
        <span className="nm">{exerciseSummary([exerciseNameFor(exOr(e.id))], 1).head}</span>
        <span className="sr">{e.sets ? `${e.sets} × ${repsOf(e)}` : ''}</span>
      </button>)}
    </div>
    {ex.length > 5 && <button className="show" onClick={() => setOpen(!open)}>{open ? t('Show less') : t('{0} more', ex.length - 5)}</button>}
    <div className="row2">
      <button className="btn" onClick={onEdit}><Icon name="pencil" />{t('Edit')}</button>
      <button className="btn acc" onClick={onAdd}><Icon name="plus" />{t('Exercise')}</button>
    </div>
  </article>
}

// The day's colour, picked from the palette (lib/day-colors.js)
function ColorPick({ id, close }) {
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const cur = routineColor(S, id)
  return <div className="dps">
    <h3>{t('Day colour')}</h3>
    <div className="pal">{DAY_PALETTE.map(c => <button key={c} style={{ '--sw': c }} className={c === cur ? 'on' : ''} aria-label={c} aria-pressed={c === cur}
      onClick={() => { update(s => setRoutineColor(s, id, c)); close() }} />)}</div>
  </div>
}
