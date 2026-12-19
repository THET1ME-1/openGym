// Stats (fork redesign, mockup https://claude.ai/artifact/D9gD3EVqeLboN6azTUaUQw, «Счёты»): no
// coloured block on top. Big numbers on the open page for all time, the road to the next round
// number, then an abacus: a rod per week, month or year with a bead for each workout, coloured by
// what it trained. A rod tapped is the period of everything under it: the body's load and the
// records. Strength, habits and body weight are all time. The old screen's charts, muscle
// recovery and weigh-ins live on at /stats/more (views/Stats.jsx). Counting is lib/stats-overview.js.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import Icon from '../components/Icon.jsx'
import BodyMap, { BodyMapLegend } from '../components/BodyMap.jsx'
import { reportSheet } from '../components/ReportSheet.jsx'
import { bwSheet } from '../sheets.jsx'
import { t, tn, dateLocale } from '../lib/i18n.js'
import { exerciseNameFor } from '../lib/i18n-core.js'
import { exOr } from '../lib/exercises.js'
import { fmtDur, fmtNum, todayISO, weekStartOf, weekOrder } from '../lib/format.js'
import { MUSCLES, MUSCLE_NAME, rankOf } from '../lib/muscles.js'
import { workoutDay } from '../lib/history.js'
import { dayPhotosOf } from '../lib/day-photos.js'
import { exerciseSummary } from '../lib/home-calendar.js'
import { WORKOUT_TYPES, workoutType, periodKey, periodKeys, overview, periodSummary, recordsIn, liftsGrowth, habits, bodyLoad } from '../lib/stats-overview.js'
import './home.css'
import './stats.css'

const nameOf = id => exerciseSummary([exerciseNameFor(exOr(id))], 1).head
const round1 = n => Math.round(n * 10) / 10
const cap = s => (s ? s[0].toLocaleUpperCase(dateLocale()) + s.slice(1) : s)

// A period's name: "October 2026", "Week of 26 Oct", "2026"
function periodName(p) {
  if (p.k === 'y') return p.key
  if (p.k === 'w') return t('Week of {0}', dayMonth(p.key))
  const d = new Date(+p.key.slice(0, 4), +p.key.slice(5, 7) - 1, 1, 12)
  return cap(new Intl.DateTimeFormat(dateLocale(), { month: 'long' }).format(d)) + ' ' + p.key.slice(0, 4)
}
// three letters, so the narrow month rods keep their labels apart ("февр." and "июнь" did not)
const monthShort = key => new Intl.DateTimeFormat(dateLocale(), { month: 'short' }).format(new Date(+key.slice(0, 4), +key.slice(5, 7) - 1, 1, 12)).replace('.', '').slice(0, 3)
// "24 November 2023" with no weekday in front of it; Russian drops its trailing "г."
const dayMonth = (iso, year) => new Intl.DateTimeFormat(dateLocale(), year ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'long' })
  .format(new Date(iso + 'T12:00:00')).replace(/\s?г\.$/, '')

/* ---------- the top: all time, on the open page ---------- */

function Head({ ov, typed }) {
  const { prev, next } = ov.milestone
  const since = typed.slice(prev)
  const best = ov.bestMonth
  return <div className="st-head">
    <div className="st-giant"><b className="num">{ov.count}</b>
      <div className="gs"><b>{tn('workout', 'workouts', ov.count)}</b>
        {ov.first && <span>{t('since {0}', dayMonth(ov.first, true))}</span>}</div></div>
    {ov.count > 0 && <div className="st-tl">
      <div><b className="num">{fmtNum(Math.round(ov.minutes / 60))}<small>{t('h')}</small></b><span>{t('in the gym, all told')}</span></div>
      <div><b className="num">{ov.streak.cur}<small>{t('wk')}</small></b><span>{t('in a row now, best {0}', ov.streak.best)}</span></div>
      {best && <div><b className="num">{best.n}</b><span>{t('in {0}, the best month', periodName({ k: 'm', key: best.key }))}</span></div>}
    </div>}
    <div className="st-road">
      <div className="tx">{t('{0} more to workout number {1}', next - ov.count, next)}</div>
      <div className="bd" style={{ '--n': Math.min(25, next - prev) }} aria-hidden="true">
        {Array.from({ length: next - prev }, (_, i) => i < since.length
          ? <i key={i} style={{ background: WORKOUT_TYPES[since[i]].color, animationDelay: Math.min(i * 8, 400) + 'ms' }} />
          : <i key={i} className="no" />)}
      </div>
    </div>
  </div>
}

/* ---------- the abacus: a rod per period, a bead per workout ---------- */

// every word spelled out in t() so the string check sees it (scripts/check-source-strings.mjs)
const SCALES = [['w', () => t('Weeks')], ['m', () => t('Months')], ['y', () => t('Years')]]
const TYPE_NAME = { upper: () => t('Upper body'), legs: () => t('Legs'), full: () => t('Full body'), cardio: () => t('Cardio'), other: () => t('Other') }
const LAST = { w: n => t('Last week: {0}', n), m: n => t('Last month: {0}', n), y: n => t('Last year: {0}', n) }

function Abacus({ S, ov, scale, setScale, sel, onPick, today, dated }) {
  const ws = weekStartOf(S)
  const keys = useMemo(() => periodKeys(scale, ov.first, today, ws), [scale, ov.first, today, ws])
  const beads = useMemo(() => {
    const by = {}
    dated.forEach(x => { const k = periodKey(scale, x.d, ws); (by[k] = by[k] || []).push(x.type) })
    return by
  }, [dated, scale, ws])
  const max = Math.max(1, ...keys.map(k => beads[k]?.length || 0))
  const [rw, bd] = { w: [18, 14], m: [24, 10], y: [104, 10] }[scale]
  const rh = scale === 'y' ? Math.ceil(max / 8) * (bd + 2) : max * (bd + 2)
  const label = k => scale === 'y' ? k : scale === 'm' ? monthShort(k) : (+k.slice(8) <= 7 ? monthShort(k) : '')
  const groups = useMemo(() => {
    const g = []
    keys.forEach(k => { const y = k.slice(0, 4); if (g.at(-1)?.y !== y) g.push({ y, keys: [] }); g.at(-1).keys.push(k) })
    return g
  }, [keys])
  const yearN = y => dated.filter(x => x.d.startsWith(y)).length
  const box = useRef(null)
  // the chosen rod stays in view: in the middle where it can be, the newest at the right edge
  useEffect(() => {
    const b = box.current, on = b?.querySelector('.rod.on')
    if (!b || !on) return
    const r = on.getBoundingClientRect(), o = b.getBoundingClientRect()
    b.scrollTo?.({ left: Math.max(0, b.scrollLeft + r.left - o.left - (o.width - r.width) / 2), behavior: b.dataset.ready ? 'smooth' : 'auto' })
    b.dataset.ready = '1'
  }, [sel.key, scale])
  return <>
    <div className="st-tabs" role="tablist" aria-label={t('Scale')}>
      {SCALES.map(([v, l]) => <button key={v} role="tab" aria-selected={scale === v} className={scale === v ? 'on' : ''} onClick={() => setScale(v)}>{l()}</button>)}
    </div>
    <div className="st-abacus" ref={box}>
      <div className="ab" style={{ '--rw': rw + 'px', '--bd': bd + 'px', '--rh': rh + 'px' }}>
        {groups.map(g => <div className="yg" key={scale + g.y}>
          {scale !== 'y' && <div className="yh"><b>{g.y}</b>{yearN(g.y)}</div>}
          <div className="rods">{g.keys.map(k => { const n = beads[k]?.length || 0
            return <button key={k} data-key={k} className={'rod' + (scale === 'y' ? ' pile' : '') + (k === sel.key ? ' on' : '')}
              onClick={() => onPick({ k: scale, key: k })} aria-pressed={k === sel.key}
              aria-label={periodName({ k: scale, key: k }) + ': ' + tn('{0} workout', '{0} workouts', n)}>
              <span className="v num">{n}</span>
              <span className="stk">{(beads[k] || []).map((type, i) => <i key={i} style={{ '--c': WORKOUT_TYPES[type].color }} />)}</span>
              <span className="lb">{label(k)}</span>
            </button> })}</div>
        </div>)}
      </div>
    </div>
  </>
}

function Pick({ S, sel }) {
  const p = periodSummary(S, sel)
  const weeks = sel.k === 'w' ? 0 : sel.k === 'y' ? 52 : new Date(+sel.key.slice(0, 4), +sel.key.slice(5, 7), 0).getDate() / 7
  return <div className="st-pick" key={sel.k + sel.key}>
    <div className="pn">{periodName(sel)}</div>
    <div className="pv num">{tn('{0} workout', '{0} workouts', p.n)}{p.minutes > 0 && ' · ' + fmtDur(p.minutes * 60000)}{p.n > 0 && weeks > 0 && ' · ' + t('{0} a week', fmtNum(round1(p.n / weeks)))}</div>
    <div className="pc">{LAST[sel.k](p.prevN)}</div>
    {p.n > 0 && <div className="st-legend">{Object.keys(WORKOUT_TYPES).filter(k => p.byType[k]).map(k =>
      <span key={k}><i style={{ '--c': WORKOUT_TYPES[k].color }} />{TYPE_NAME[k]()} <b className="num">{p.byType[k]}</b></span>)}</div>}
  </div>
}

/* ---------- under the abacus ---------- */

function BodyBlock({ S, sel }) {
  const load = useMemo(() => bodyLoad(S, sel), [S.workouts, sel.k, sel.key])
  const { worked } = rankOf(load)
  const max = worked.length ? load[worked[0]] : 0
  const little = MUSCLES.filter(m => !['serratus', 'hip-flexors', 'tibialis'].includes(m) && !((load[m] || 0) >= max * 0.12))
  return <section className="st-blk">
    <div className="bh"><b>{t('Load on the body')}</b><span>{periodName(sel)}</span></div>
    {max > 0 ? <>
      <BodyMap load={load} body={S.body === 'female' ? 'female' : 'male'} className="st-map" />
      <BodyMapLegend />
      <div className="st-mrows">{worked.slice(0, 5).map(m => <div className="mr" key={m}>
        <span className="nm">{t(MUSCLE_NAME[m])}</span><span className="vv num">{tn('{0} set', '{0} sets', Math.round(load[m]))}</span>
        <span className="tr"><i style={{ width: (load[m] / max * 100).toFixed(1) + '%' }} /></span></div>)}</div>
      {little.length > 0 && <>
        <div className="st-miss">{t('Little or none')}</div>
        <div className="st-chips">{little.slice(0, 4).map(m => <span className="chip" key={m}>{t(MUSCLE_NAME[m])}
          <small>{load[m] ? tn('{0} set', '{0} sets', Math.round(load[m])) : t('none')}</small></span>)}</div>
      </>}
    </> : <div className="st-empty">{t('No workouts in this period.')}</div>}
  </section>
}

function Records({ S, sel }) {
  const [all, setAll] = useState(false)
  const list = useMemo(() => recordsIn(S, sel), [S.workouts, sel.k, sel.key])
  const last = useMemo(() => recordsIn(S, null)[0], [S.workouts])
  useEffect(() => setAll(false), [sel.k, sel.key])
  const shown = all ? list : list.slice(0, 4)
  return <section className="st-blk">
    <div className="bh"><b>{t('Records')}</b><span>{periodName(sel)}</span></div>
    {list.length ? <>
      {shown.map((r, i) => <div className="st-rec" key={r.d + r.id + i}>
        <span className="g"><Icon name="trophy" /></span>
        <span className="tx"><b>{nameOf(r.id)}</b><span className="num">{fmtNum(r.w)} {S.unit} × {r.r} · {dayMonth(r.d)}</span></span>
        <span className="up num">+{fmtNum(round1(r.gain))} {S.unit}<small>{t('to the estimated max')}</small></span>
      </div>)}
      {list.length > 4 && <button className="st-more" onClick={() => setAll(v => !v)}>{all ? t('Show less') : t('{0} more', list.length - 4)}</button>}
    </> : <div className="st-empty">{last ? t('No new records here. The last one: {0}, {1}.', nameOf(last.id).toLocaleLowerCase(dateLocale()), dayMonth(last.d, last.d.slice(0, 4) !== todayISO().slice(0, 4))) : t('Records show up from the second time you do an exercise.')}</div>}
  </section>
}

function Lifts({ S }) {
  const rows = useMemo(() => liftsGrowth(S), [S.workouts, S.unit])
  if (!rows.length) return null
  return <section className="st-blk">
    <div className="bh"><b>{t('How strength grows')}</b><span>{t('since the first workouts')}</span></div>
    {rows.map(r => {
      const v = r.monthly.map(x => x.est), lo = Math.min(...v), hi = Math.max(...v), n = v.length
      const d = 'M' + v.map((y, i) => `${(n === 1 ? 150 : i / (n - 1) * 300).toFixed(1)} ${(30 - (hi === lo ? 14 : (y - lo) / (hi - lo) * 26)).toFixed(1)}`).join('L')
      return <div className="st-lift" key={r.id}>
        <div className="lt"><span className="nm">{nameOf(r.id)}</span><span className={'ch num' + (r.change > 0 ? ' pos' : '')}>{(r.change > 0 ? '+' : '') + r.change}%</span></div>
        <svg viewBox="-4 -2 308 36" preserveAspectRatio="none" aria-hidden="true"><path d={d} vectorEffect="non-scaling-stroke" /></svg>
        <div className="ls num">{t('About {0} then, {1} now', fmtNum(Math.round(r.was)) + ' ' + S.unit, fmtNum(Math.round(r.now)) + ' ' + S.unit)} · {tn('{0} workout', '{0} workouts', r.sessions)}</div>
      </div>
    })}
  </section>
}

function Habits({ S, today }) {
  const h = useMemo(() => habits(S, today), [S.workouts, today, S.weekStart])
  const mx = Math.max(1, ...h.weekdays)
  const fmt = new Intl.DateTimeFormat(dateLocale(), { weekday: 'short' })
  // a known Sunday plus the weekday number gives its short name
  const dayName = d => fmt.format(new Date(2024, 0, 7 + d, 12)).replace('.', '')
  return <section className="st-blk">
    <div className="bh"><b>{t('Habits')}</b><span>{t('all time')}</span></div>
    <div className="st-wd">{weekOrder(weekStartOf(S)).map((d, i) => <div key={d} className={'c' + (h.weekdays[i] === mx ? ' top' : '')}>
      <b className="num">{h.weekdays[i]}</b><i style={{ height: Math.max(4, h.weekdays[i] / mx * 64) + 'px' }} /><span>{dayName(d)}</span></div>)}</div>
    <div className="st-trio">
      {h.hour != null && <div><b className="num">{h.hour}:00</b><span>{t('your usual start')}</span></div>}
      {h.minutes != null && <div><b className="num">{t('{0} min', h.minutes)}</b><span>{t('a workout lasts')}</span></div>}
      <div><b className="num">{fmtNum(round1(h.perWeek))}</b><span>{t('a week on average')}</span></div>
    </div>
  </section>
}

function Weight({ S }) {
  const bw = (S.bodyweight || []).filter(b => b && Number.isFinite(b.w) && b.d).slice().sort((a, b) => a.d.localeCompare(b.d))
  const last = bw.at(-1), first = bw[0]
  let line = null
  if (bw.length > 1) {
    const lo = Math.min(...bw.map(b => b.w)), hi = Math.max(...bw.map(b => b.w))
    const t0 = new Date(first.d + 'T12:00:00').getTime(), t1 = new Date(last.d + 'T12:00:00').getTime()
    line = 'M' + bw.map(b => `${((new Date(b.d + 'T12:00:00').getTime() - t0) / Math.max(1, t1 - t0) * 200).toFixed(1)} ${(58 - (hi === lo ? 26 : (b.w - lo) / (hi - lo) * 52)).toFixed(1)}`).join('L')
  }
  const delta = last && first ? round1(last.w - first.w) : 0
  return <section className="st-blk">
    <div className="bh"><b>{t('Body weight')}</b>
      <button className="st-log" onClick={() => bwSheet()}><Icon name="plus" />{t('Log')}</button></div>
    {last ? <div className="st-bw">
      <div className="val"><b className="num">{fmtNum(last.w)} {S.unit}</b>
        <span className="num">{bw.length > 1 ? t('{0} since {1}', (delta > 0 ? '+' : '') + fmtNum(delta) + ' ' + S.unit, dayMonth(first.d, true)) : dayMonth(last.d, true)}</span></div>
      {line && <svg viewBox="0 0 200 60" preserveAspectRatio="none" aria-hidden="true"><path className="ar" d={line + 'L200 60L0 60Z'} /><path className="ln" d={line} vectorEffect="non-scaling-stroke" /></svg>}
    </div> : <div className="st-empty">{t('Log your weight and its line shows up here.')}</div>}
  </section>
}

// The ways on. Balance has nothing to read before a workout and photos nothing before one or a
// photo, as the old Stats cards held back; the row then shares its width among the rest.
const LINKS = [
  ['ruler', () => t('Measurements'), '/measurements', () => true],
  ['camera', () => t('Photos'), '/progress-photos', (S, n) => n > 0 || dayPhotosOf(S).length > 0],
  ['gauge', () => t('Balance'), '/structural-balance', (S, n) => n > 0],
  ['history', () => t('History'), '/history', () => true],
  ['chartLine', () => t('Charts'), '/stats/more', () => true],
]

export default function StatsOverview() {
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const today = todayISO()
  const ws = weekStartOf(S)
  const ov = useMemo(() => overview(S, today), [S.workouts, today, ws])
  // every workout with its day and what it trained, oldest first: the beads
  const dated = useMemo(() => (S.workouts || []).map(w => ({ d: workoutDay(w), w })).filter(x => x.d)
    .sort((a, b) => a.d.localeCompare(b.d) || (a.w.start || 0) - (b.w.start || 0))
    .map(x => ({ d: x.d, type: workoutType(x.w) })), [S.workouts])
  const [scale, setScaleState] = useState('m')
  const [sel, setSel] = useState({ k: 'm', key: today.slice(0, 7) })
  const setScale = k => { setScaleState(k); setSel({ k, key: periodKey(k, today, ws) }) }
  return <div className="home narrow st">
    <div className="hdr st-hdr"><h1>{t('Stats')}</h1>
      <div className="hdr-actions">
        <button className="hm-rb" onClick={reportSheet} aria-label={t('Performance report')}><Icon name="note" /></button>
        <button className="hm-rb" onClick={() => nav('/history')} aria-label={t('History')}><Icon name="history" /></button>
      </div></div>
    <Head ov={ov} typed={dated.map(x => x.type)} />
    {ov.count > 0 ? <>
      <Abacus S={S} ov={ov} scale={scale} setScale={setScale} sel={sel} onPick={setSel} today={today} dated={dated} />
      <Pick S={S} sel={sel} />
      <BodyBlock S={S} sel={sel} />
      <Records S={S} sel={sel} />
      <Lifts S={S} />
      <Habits S={S} today={today} />
    </> : <div className="st-first">{t('Your first workout lands here as a bead.')}</div>}
    <Weight S={S} />
    {(() => {
      const links = LINKS.filter(l => l[3](S, ov.count))
      return <div className="st-links" style={{ '--n': links.length }}>{links.map(([icon, label, to]) =>
        <button key={to} onClick={() => nav(to)}><Icon name={icon} />{label()}</button>)}</div>
    })()}
  </div>
}
