import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import Icon from './Icon.jsx'
import { t } from '../lib/i18n.js'
import { glyphOf, GLYPH_GROUPS } from '../lib/glyphs.js'
import { DAY_PALETTE, routineColor, setRoutineColor } from '../lib/day-colors.js'

// Fork (owner, 20.12.2026: "you made icons and colours for the days, where do I change them?"):
// a day's colour and icon on one sheet, opened from the day's own screen and from its card on
// Plan. A pick shows at once on the sheet and everywhere else; the sheet stays open for the other.
function DayLook({ id }) {
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const r = S.routines.find(x => x.id === id)
  if (!r) return null
  const color = routineColor(S, id), glyph = glyphOf(r.emoji)
  return <div className="dps dlook" style={{ '--dc': color }}>
    <div className="dlook-h">
      <span className="gl"><Icon name={glyph} /></span>
      <h3>{r.name}</h3>
    </div>
    <div className="sect-t dlook-s">{t('Day colour')}</div>
    <div className="pal">{DAY_PALETTE.map(c => <button key={c} style={{ '--sw': c }} className={c === color ? 'on' : ''} aria-label={c} aria-pressed={c === color}
      onClick={() => update(s => setRoutineColor(s, id, c))} />)}</div>
    {GLYPH_GROUPS.map(g => <div key={g.key} className="dlook-g">
      <div className="sect-t dlook-s">{t(g.key)}</div>
      <div className="glyph-grid">
        {g.items.map(n => <button key={n} className={'glyph-cell' + (n === glyph ? ' on' : '')} aria-label={n} aria-pressed={n === glyph}
          onClick={() => update(s => { const day = s.routines.find(x => x.id === id); if (day) day.emoji = n })}>
          <Icon name={n} />
        </button>)}
      </div>
    </div>)}
  </div>
}

export const dayLookSheet = id => useUI.getState().openSheet(() => <DayLook id={id} />)
