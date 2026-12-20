import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { streakWeeks } from '../lib/history.js'
import { fmtDate, fmtNum, fmtVol, fmtDur, todayISO } from '../lib/format.js'
import { t, tn } from '../lib/i18n.js'
import { bwSheet, goalSheet, weighInsSheet, workoutDetailSheet } from '../sheets.jsx'
import Icon from '../components/Icon.jsx'
import HomeCalendar from '../components/HomeCalendar.jsx'
import DayCard from '../components/DayCard.jsx'
import DayPickerSheet from '../components/DayPickerSheet.jsx'
import { dayActionsSheet } from '../components/DayActions.jsx'
import { useConnectionTrouble } from '../components/SyncBanner.jsx'
import { useUI } from '../store/useUI.js'
import { weekPips, weightChange, recentWorkouts, latestMeasurements } from '../lib/home-calendar.js'
import { routineColor } from '../lib/day-colors.js'
import { glyphOf } from '../lib/glyphs.js'
import { toMeasurementDisplay } from '../lib/measurements.js'
import { weighInAt } from '../lib/bodyweight.js'
import './home.css'

// Home (fork redesign, mockup https://claude.ai/artifact/JXg6Zh5rKnNfRZnm2aN1hD): the week and
// the gym card and profile on top, the month calendar that folds into a week on scroll, the card
// of the selected day, weight and measurements, the last sessions. Deep charts stay in Stats.

// The weight curve of the last weigh-ins, drawn into a 140×34 box
function Spark({ points }) {
  if (points.length < 2) return null
  const ys = points.map(p => p.y), lo = Math.min(...ys), hi = Math.max(...ys)
  const xy = points.map((p, i) => `${(i / (points.length - 1) * 136 + 2).toFixed(1)},${(30 - (hi === lo ? 0.5 : (p.y - lo) / (hi - lo)) * 26).toFixed(1)}`)
  const end = xy[xy.length - 1].split(',')
  return <svg className="spark" viewBox="0 0 140 34" preserveAspectRatio="none" aria-hidden="true">
    <polyline points={xy.join(' ')} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    <circle cx={end[0]} cy={end[1]} r="3.5" fill="currentColor" />
  </svg>
}

export default function Home() {
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const user = useStore(s => s.user)
  const trouble = useConnectionTrouble()
  const today = todayISO()
  const [sel, setSel] = useState(today)
  const openPicker = () => useUI.getState().openSheet(close => <DayPickerSheet close={close} nav={nav} />)

  // Header: this week's sessions as pips, the streak under them
  const pips = weekPips(S, today)
  const streak = streakWeeks(S)
  const empty = !S.routines.length

  // Weight: the latest weigh-in, its change over a week, the goal
  const wc = weightChange(S)
  const bwPoints = [...(S.bodyweight || [])].sort((a, b) => String(a.d).localeCompare(String(b.d))).slice(-12).map(b => ({ t: weighInAt(b), y: b.w }))
  const meas = latestMeasurements(S)
  const unit = S.unit || 'kg'
  const showWeight = S.showWeightCard !== false
  const recent = recentWorkouts(S, 4)

  return <div className="home narrow">
    <header className="hm-top">
      <button className="hm-streak" onClick={() => nav('/history')}>
        <span className="fl"><Icon name="flame" />{streak > 0 && <b>{streak}</b>}</span>
        {empty
          ? <span className="tt"><span className="t1">{t('First week ahead')}</span><span className="t2">{t('Pick a plan and the streak starts')}</span></span>
          : <span className="tt">
              <span className="t1">{pips.planned ? t('Week {0} of {1}', pips.done, pips.planned) : t('{0} this week', pips.done)}
                <span className="pips">{pips.items.map((p, i) => <i key={i} className={p.done ? '' : 'o'} style={p.color ? { '--dc': p.color } : undefined} />)}</span></span>
              <span className="t2">{tn('{0} week in a row', '{0} weeks in a row', streak)}</span>
            </span>}
      </button>
      {S.checkIn !== false && <button className="hm-rb" onClick={() => nav('/checkin')} aria-label={t('Check in')}><Icon name="qr" /></button>}
      {/* No account (a guest, a phone kept local): a small mark on the profile, the words are in
          Settings → Account. A connection problem marks it in orange instead. */}
      {/* The owner: the profile button opens Settings itself, signed in or not; Account is its first row. */}
      <button className="hm-rb av" onClick={() => nav('/settings')}
        aria-label={t('Settings') + (trouble ? ', ' + t('Connection problem') : !user ? '. ' + t('Guest mode: your data lives only in this browser.') : '')}>
        {user?.name ? user.name.trim().charAt(0).toUpperCase() : <Icon name="person" />}
        {trouble ? <span className="tab-dot" aria-hidden="true" /> : !user && <span className="tab-dot guest" aria-hidden="true" />}
      </button>
    </header>

    {/* a day tapped is the day of the card below, and its sheet of what can be done with it */}
    <HomeCalendar S={S} today={today} sel={sel} onSelect={iso => { setSel(iso); dayActionsSheet(S, iso, today, nav) }} />

    <DayCard S={S} today={today} sel={sel} onToday={() => setSel(today)} onPick={openPicker} nav={nav} />

    <section className={'hm-duo' + (showWeight ? '' : ' one')}>
      {showWeight && <div className="hm-blk" role="button" tabIndex={0} onClick={e => { if (!e.target.closest('button')) weighInsSheet() }}>
        <div className="bh"><span>{t('Body weight')}</span><button className="add" onClick={() => bwSheet()} aria-label={t('Log')}><Icon name="plus" /></button></div>
        {wc ? <>
          <div className="big">{fmtNum(wc.w)}<small>{unit}</small></div>
          <div className="sub">
            {wc.delta != null && <>{t('{0} in a week', (wc.delta > 0 ? '+' : wc.delta < 0 ? '−' : '') + fmtNum(Math.abs(wc.delta)))} · </>}
            <button onClick={goalSheet}>{S.targetW ? t('Goal') + ' ' + fmtNum(S.targetW) : t('Goal')}</button>
          </div>
          <Spark points={bwPoints} />
        </> : <div className="empty">{t('No weigh-ins yet. Log your weight to start the curve.')}</div>}
      </div>}
      <div className="hm-blk" role="button" tabIndex={0} onClick={e => { if (!e.target.closest('button')) nav('/measurements') }}>
        <div className="bh"><span>{t('Measurements')}</span><button className="add" onClick={() => nav('/measurements')} aria-label={t('Measurements')}><Icon name="plus" /></button></div>
        {meas && <div className="when">{fmtDate(meas.d)}</div>}
        {meas ? <div className="mlist">
          {meas.rows.slice(0, 4).map(r => {
            const v = toMeasurementDisplay(r.value, unit, r.field)
            const d = r.delta == null ? null : toMeasurementDisplay(Math.abs(r.delta), unit, r.field)
            return <div key={r.key} className="mrow"><span>{r.field.custom ? r.label : t(r.label)}</span>
              <span><b>{fmtNum(v)}</b>{r.delta != null && <em>{r.delta > 0 ? '+' : r.delta < 0 ? '−' : ''}{fmtNum(d)}</em>}</span></div>
          })}
        </div> : <div className="empty">{t('No measurements yet')}</div>}
      </div>
    </section>

    {recent.length > 0 && <section className="hm-rec">
      <div className="rh"><span>{t('Recent')}</span><button onClick={() => nav('/history')}>{t('All history')}</button></div>
      {recent.map(x => {
        const r = x.routineId && S.routines.find(y => y.id === x.routineId)
        return <button key={x.w.id} className="hm-ri" style={r ? { '--dc': routineColor(S, r.id) } : undefined} onClick={() => workoutDetailSheet(x.w)}>
          <span className="gx"><Icon name={r ? glyphOf(r.emoji) : 'figureStrength'} /></span>
          <span className="l"><b>{x.w.name || r?.name || t('Workout')}</b><small>{fmtDate(x.iso)}</small></span>
          <span className="r"><b>{fmtVol(x.volume, unit)}</b><small>{fmtDur(x.ms)}</small></span>
        </button>
      })}
    </section>}
    <div id="hm-tail" />
  </div>
}
