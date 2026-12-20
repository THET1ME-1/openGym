import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store/useStore.js'
import Icon from './Icon.jsx'
import { openPage, PageHead } from './Page.jsx'
import { t } from '../lib/i18n.js'
import { glyphOf, GLYPH_GROUPS } from '../lib/glyphs.js'
import { DAY_PALETTE, routineColor, setRoutineColor, savedColorsOf, saveColor, forgetColor, normalHex, hexToHsv, hsvToHex } from '../lib/day-colors.js'

const clamp01 = x => Math.max(0, Math.min(1, x))

// Fork (owner, 20.12.2026: "why so few colours? A full colour picker with hex, the colour saved so
// I can use it again"): a square of saturation and value, a bar of hues and the hex as text. A
// drag shows the colour at once (onLive) and writes it when the finger lets go (onPick), so one
// drag is one change, not a hundred.
function ColorPicker({ value, onLive, onPick }) {
  const [hsv, setHsv] = useState(() => hexToHsv(value))
  const [text, setText] = useState(value)
  const drag = useRef(null)
  // a colour picked elsewhere (the row of colours) moves the picker to it
  useEffect(() => {
    if (drag.current) return
    if (hsvToHex(hsv) !== value) setHsv(hexToHsv(value))
    setText(value)
  }, [value])
  const set = (next, end) => {
    setHsv(next)
    const hex = hsvToHex(next)
    setText(hex)
    if (end) onPick(hex)
    else onLive(hex)
  }
  const at = (e, el) => { const r = el.getBoundingClientRect(); return { x: clamp01((e.clientX - r.left) / r.width), y: clamp01((e.clientY - r.top) / r.height) } }
  const bind = read => ({
    onPointerDown: e => { drag.current = true; e.currentTarget.setPointerCapture?.(e.pointerId); set(read(at(e, e.currentTarget)), false) },
    onPointerMove: e => { if (drag.current) set(read(at(e, e.currentTarget)), false) },
    onPointerUp: e => { if (!drag.current) return; drag.current = null; set(read(at(e, e.currentTarget)), true) },
    onPointerCancel: () => { drag.current = null; onPick(hsvToHex(hsv)) },
  })
  const square = bind(p => ({ h: hsv.h, s: p.x, v: 1 - p.y }))
  const hue = bind(p => ({ ...hsv, h: Math.min(359.9, p.x * 360) }))
  const key = (e, dx, dy) => { e.preventDefault(); set({ h: hsv.h, s: clamp01(hsv.s + dx), v: clamp01(hsv.v + dy) }, true) }
  return <div className="cp">
    <div className="cp-sv" style={{ '--h': hsv.h }} {...square} role="slider" tabIndex={0} aria-label={t('Saturation and brightness')}
      aria-valuetext={hsvToHex(hsv)}
      onKeyDown={e => ({ ArrowRight: () => key(e, .02, 0), ArrowLeft: () => key(e, -.02, 0), ArrowUp: () => key(e, 0, .02), ArrowDown: () => key(e, 0, -.02) }[e.key]?.())}>
      <i style={{ left: hsv.s * 100 + '%', top: (1 - hsv.v) * 100 + '%' }} />
    </div>
    <div className="cp-hue" {...hue} role="slider" tabIndex={0} aria-label={t('Hue')} aria-valuemin={0} aria-valuemax={360} aria-valuenow={Math.round(hsv.h)}
      onKeyDown={e => { const d = e.key === 'ArrowRight' ? 5 : e.key === 'ArrowLeft' ? -5 : 0; if (d) { e.preventDefault(); set({ ...hsv, h: (hsv.h + d + 360) % 360 }, true) } }}>
      <i style={{ left: hsv.h / 3.6 + '%', '--h': hsv.h }} />
    </div>
    <label className="cp-hex">
      <span>HEX</span>
      <input id="day-colour-hex" className="input" value={text} maxLength={7} spellCheck={false} autoCapitalize="off" autoComplete="off" aria-label={t('Colour code')}
        onChange={e => { setText(e.target.value); const c = normalHex(e.target.value); if (c) { setHsv(hexToHsv(c)); onPick(c) } }}
        onBlur={() => setText(value)} />
    </label>
  </div>
}

// Fork (owner, 20.12.2026: "you made icons and colours for the days, where do I change them?",
// then "why is this a popup and not a screen, and why are the icons laid out so dumbly?"): a
// day's colour and icon on a screen of their own, opened from the day's screen and from its card
// on Plan. On top the day as it looks; under it the colours in one row (the palette, the colours
// saved, a colour of its own); then the icon groups as one row of tabs over a big grid of the
// group picked. A pick shows at once, here and everywhere.
function DayLook({ id, close }) {
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const r = S.routines.find(x => x.id === id)
  const glyph = glyphOf(r?.emoji)
  // the group of the day's icon opens first
  const [tab, setTab] = useState(() => Math.max(0, GLYPH_GROUPS.findIndex(g => g.items.includes(glyph))))
  const saved = savedColorsOf(S)
  const stored = routineColor(S, id)
  const [live, setLive] = useState(null)
  // the picker opens by itself on a colour that is in neither row
  const [own, setOwn] = useState(() => !DAY_PALETTE.includes(stored) && !saved.includes(stored))
  if (!r) return null
  const color = live || stored
  const pick = c => { setLive(null); update(s => setRoutineColor(s, id, c)) }
  const isSaved = saved.includes(color), isPalette = DAY_PALETTE.includes(color)
  const group = GLYPH_GROUPS[tab]
  const swatch = c => <button key={c} style={{ '--sw': c }} className={c === color ? 'on' : ''} aria-label={c} aria-pressed={c === color} onClick={() => pick(c)} />
  return <div className="dlook" style={{ '--dc': color }}>
    <PageHead title={t('Colour and icon')} close={close}>
      <button className="dlook-ok" onClick={close}>{t('Done')}</button>
    </PageHead>
    <div className="dlook-day">
      <span className="gl"><Icon name={glyph} /></span>
      <b>{r.name}</b>
    </div>
    <div className="dlook-s">{t('Day colour')}</div>
    <div className="pal">
      {DAY_PALETTE.map(swatch)}
      {saved.length > 0 && <span className="pal-gap" aria-hidden="true" />}
      {saved.map(swatch)}
      <button className={'pal-own' + (own ? ' open' : '')} aria-label={t('Own colour')} aria-expanded={own} onClick={() => setOwn(!own)}>
        <Icon name={own ? 'xmark' : 'plus'} />
      </button>
    </div>
    {own && <div className="dlook-own">
      <ColorPicker value={color} onLive={setLive} onPick={pick} />
      {!isPalette && <button className="dlook-save" onClick={() => update(s => (isSaved ? forgetColor(s, color) : saveColor(s, color)))}>
        <Icon name={isSaved ? 'xmark' : 'plus'} />{isSaved ? t('Remove from my colours') : t('Save colour')}
      </button>}
    </div>}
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
