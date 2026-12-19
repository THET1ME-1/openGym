import { useState } from 'react'
import { useStore } from '../store/useStore.js'
import Icon from './Icon.jsx'
import { t } from '../lib/i18n.js'
import { exCount, todayISO } from '../lib/format.js'
import { programsOf } from '../lib/programs.js'
import { REST } from '../lib/rotation.js'
import { DAY_PALETTE, routineColor, setRoutineColor } from '../lib/day-colors.js'
import { glyphOf } from '../lib/glyphs.js'
import { tn } from '../lib/i18n.js'
import { dayOverrideSheet } from '../sheets.jsx'

// "Choose a different workout" from Home's narrow button (fork redesign): the programs as chips,
// the days of the one shown, your own session and the way to all programs. Picking a day makes it
// today's session through the per-date override the day sheet already writes (S.dayPlan[today]),
// so it is a choice for today only and the calendar shows it at once. The circle at the end of a
// day opens the palette of its colour (lib/day-colors.js).
export default function DayPickerSheet({ close, nav }) {
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const fallback = t('My program')
  const programs = programsOf(S, fallback)
  const [shown, setShown] = useState(() => (programs.find(p => p.active) || programs[0])?.id)
  const [palette, setPalette] = useState(null)
  const today = todayISO()
  const program = programs.find(p => p.id === shown) || programs[0]
  const days = (program?.days || []).filter(id => id !== REST).map(id => S.routines.find(r => r.id === id)).filter(Boolean)
  const setCount = r => (r.ex || []).reduce((n, e) => n + (Number(e.sets) || 0), 0)

  const pick = id => {
    close()
    if (S.active) { nav('/workout'); return }
    update(s => { s.dayPlan[today] = id })
  }

  return <div className="dps">
    <h3 style={{ marginBottom: 2 }}>{t('Other workout')}</h3>
    <div className="sh-s">{t('Your pick replaces today only.')}</div>
    {programs.length > 1 && <div className="prg">
      {programs.map(p => <button key={p.id} className={p.id === program?.id ? 'on' : ''} onClick={() => setShown(p.id)}>{p.name}</button>)}
    </div>}
    {days.map(r => {
      const color = routineColor(S, r.id)
      return <div key={r.id}>
        <div className="dr" style={{ '--dc': color }}>
          <button className="c" onClick={() => pick(r.id)} aria-label={r.name}><Icon name={glyphOf(r.emoji)} /></button>
          <button className="tx" onClick={() => pick(r.id)}>
            <b>{r.name}</b>
            <span>{exCount((r.ex || []).length)}{setCount(r) ? ' · ' + tn('{0} set', '{0} sets', setCount(r)) : ''}</span>
          </button>
          <button className="clr" onClick={() => setPalette(palette === r.id ? null : r.id)} aria-label={t('Day colour')} aria-expanded={palette === r.id}><i /></button>
        </div>
        {palette === r.id && <div className="pal">
          {DAY_PALETTE.map(c => <button key={c} style={{ '--sw': c }} className={c === color ? 'on' : ''} aria-label={c} aria-pressed={c === color}
            onClick={() => update(s => setRoutineColor(s, r.id, c))} />)}
        </div>}
      </div>
    })}
    <button className="dr free" onClick={() => { close(); nav('/workout') }}>
      <span className="c"><Icon name="plus" /></span>
      <span className="tx"><b>{t('Your own workout')}</b><span>{t('No plan, exercises as you go')}</span></span>
    </button>
    {/* The day itself: rest today or a note (the day sheet), and back to the plan after a pick */}
    {S.dayPlan[today] !== undefined && !S.active && <button className="dr more" onClick={() => { close(); update(s => { delete s.dayPlan[today] }) }}>
      <span className="c"><Icon name="repeat" /></span>
      <span className="tx"><b>{t('Back to the plan')}</b><span>{t('Today goes back to what the plan says')}</span></span>
    </button>}
    <button className="dr more" onClick={() => { close(); dayOverrideSheet(today) }}>
      <span className="c"><Icon name="moon" /></span>
      <span className="tx"><b>{t('Rest or a note for today')}</b><span>{t('The day sheet: a rest day, another session, a note')}</span></span>
      <span className="chev"><Icon name="chevronRight" /></span>
    </button>
    <button className="dr more" onClick={() => { close(); nav('/plan') }}>
      <span className="c"><Icon name="clipboard" /></span>
      <span className="tx"><b>{t('All programs')}</b><span>{t('Create, edit or switch the running one')}</span></span>
      <span className="chev"><Icon name="chevronRight" /></span>
    </button>
    <div className="sh-s" style={{ paddingTop: 4 }}>{t('The circle next to a day sets its colour.')}</div>
  </div>
}
