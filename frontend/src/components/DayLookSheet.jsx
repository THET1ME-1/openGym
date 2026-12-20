import { useState } from 'react'
import { useStore } from '../store/useStore.js'
import Icon from './Icon.jsx'
import { openPage, PageHead } from './Page.jsx'
import { t } from '../lib/i18n.js'
import { glyphOf, GLYPH_GROUPS } from '../lib/glyphs.js'
import { DAY_PALETTE, routineColor, setRoutineColor } from '../lib/day-colors.js'

// Fork (owner, 20.12.2026: "you made icons and colours for the days, where do I change them?",
// then "why is this a popup and not a screen, and why are the icons laid out so dumbly?"): a
// day's colour and icon on a screen of their own, opened from the day's screen and from its card
// on Plan. On top the day as it looks; under it the palette in one row; then the icon groups as
// one row of tabs over a big grid of the group picked. A pick shows at once, here and everywhere.
function DayLook({ id, close }) {
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const r = S.routines.find(x => x.id === id)
  const glyph = glyphOf(r?.emoji)
  // the group of the day's icon opens first
  const [tab, setTab] = useState(() => Math.max(0, GLYPH_GROUPS.findIndex(g => g.items.includes(glyph))))
  if (!r) return null
  const color = routineColor(S, id)
  const group = GLYPH_GROUPS[tab]
  return <div className="dlook" style={{ '--dc': color }}>
    <PageHead title={t('Colour and icon')} close={close}>
      <button className="hm-go dlook-ok" onClick={close}>{t('Done')}</button>
    </PageHead>
    <div className="dlook-day">
      <span className="gl"><Icon name={glyph} /></span>
      <b>{r.name}</b>
    </div>
    <div className="dlook-s">{t('Day colour')}</div>
    <div className="pal">{DAY_PALETTE.map(c => <button key={c} style={{ '--sw': c }} className={c === color ? 'on' : ''} aria-label={c} aria-pressed={c === color}
      onClick={() => update(s => setRoutineColor(s, id, c))} />)}</div>
    <div className="dlook-tabs" role="tablist" aria-label={t('Pick an icon')}>
      {GLYPH_GROUPS.map((g, i) => <button key={g.key} role="tab" aria-selected={i === tab} className={i === tab ? 'on' : ''} onClick={() => setTab(i)}>
        {t(g.key)}<small>{g.items.length}</small>
      </button>)}
    </div>
    <div className="dlook-grid" role="tabpanel" key={group.key}>
      {group.items.map(n => <button key={n} className={'dlook-cell' + (n === glyph ? ' on' : '')} aria-label={n} aria-pressed={n === glyph}
        onClick={() => update(s => { const day = s.routines.find(x => x.id === id); if (day) day.emoji = n })}>
        <Icon name={n} />
      </button>)}
    </div>
  </div>
}

export const dayLookSheet = id => openPage(close => <DayLook id={id} close={close} />)
