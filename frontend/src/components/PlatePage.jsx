// Fork: the plate screen of a workout. You put on the plates you loaded, left and right, and pick
// the bar; the set takes the sum (lib/plates.js withSetPlates). The owner: "в калькуляторе указать
// блины какие я поставил слева и справа + сам вес грифа"; a lever machine is the same without a bar.
// A tap on a plate in the strip puts it on both sides, or on the side picked; a tap on a plate on
// the bar takes it off (on both sides while they are loaded alike). Nothing is written until Save:
// Back leaves the set and the exercise's bar as they were. The bars are your own list
// (lib/bar.js barListOf), edited on the Your bars sheet and kept for good.
import { useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { exOr } from '../lib/exercises.js'
import { exerciseNameFor, t } from '../lib/i18n.js'
import { fmtNum, fmtPlate } from '../lib/format.js'
import { usesBar, barTypeWeight, barListOf, withBarList } from '../lib/bar.js'
import { baseWeightFor, loadKindFor, platesAtHand, platesOfSet, withSetPlates } from '../lib/plates.js'
import { openPage, PageHead } from './Page.jsx'
import { Rig, plateDiam, plateWidth } from './Rig.jsx'
import Icon from './Icon.jsx'
import './plate-page.css'

const total = (list, base) => Math.round((base + list.reduce((s, p) => s + p, 0)) * 1000) / 1000
const sorted = list => list.slice().sort((a, b) => b - a)

/** Opens the plate screen for a set. `hint` is the plates of the same weight last time, if any.
 *  `onSave(fn, bar)` gets the set's new row from `fn(row)` and the bar picked. */
export function platePage(entryIdx, setIdx, onSave, hint = null) {
  openPage(close => <PlatePage entryIdx={entryIdx} setIdx={setIdx} onSave={onSave} hint={hint} close={close} />)
}

function PlatePage({ entryIdx, setIdx, onSave, hint, close }) {
  const S = useStore(s => s.S)
  const entry = S.active?.entries?.[entryIdx]
  const set = entry?.sets?.[setIdx]
  const cfg = { ...(entry?.target || {}), id: entry?.id }
  const ex = exOr(entry?.id)
  const bar = usesBar(ex)
  const [base, setBase] = useState(() => (bar ? baseWeightFor(S, ex) : 0))
  const [pl, setPl] = useState(() => platesOfSet(set?.pl || !hint ? set : { ...set, pl: hint }, loadKindFor(S, cfg), base, platesAtHand(S)) || { L: [], R: [] })
  const [mirror, setMirror] = useState(() => pl.L.join() === pl.R.join())
  const [side, setSide] = useState('L')
  const [mark, setMark] = useState(null)
  if (!entry || !set) return null
  const unit = S.unit
  const sum = total([...pl.L, ...pl.R], base)
  const sizes = platesAtHand(S).map(p => p.w)

  const put = p => {
    const add = list => sorted([...list, p])
    const next = mirror ? { L: add(pl.L), R: add(pl.R) } : { ...pl, [side]: add(pl[side]) }
    setPl(next); setMark([mirror ? 'both' : side, next[mirror ? 'L' : side].lastIndexOf(p)])
  }
  const take = (s, i) => {
    const p = pl[s][i]
    const next = { ...pl, [s]: pl[s].filter((_, j) => j !== i) }
    const other = s === 'L' ? 'R' : 'L'
    if (mirror) { const j = next[other].lastIndexOf(p); if (j > -1) next[other] = next[other].filter((_, k) => k !== j) }
    setPl(next); setMark(null)
  }
  const chooseSide = v => {
    if (v === 'both') { setMirror(true); if (pl.L.join() !== pl.R.join()) setPl({ L: pl.L, R: pl.L.slice() }) }
    else { setMirror(false); setSide(v) }
  }
  const bars = [...new Set([...barListOf(S), base])].sort((a, b) => a - b)
  // The bar goes on the exercise with Save: its own weight, or back on the type's (yours or the
  // built-in) when that is the one picked, so it keeps following your bars. 0 is "no bar".
  const save = () => {
    onSave(row => withSetPlates(row, pl, base), bar ? base : null)
    close()
  }

  return <div className="exc pp">
    <PageHead title={t('Plates')} sub={t('Set {0}', setIdx + 1) + ' · ' + exerciseNameFor(ex)} close={close} />
    <div className="pp-total"><b className="num">{fmtNum(sum)}</b><small>{unit}</small></div>
    <p className="pp-sum num">{[t('Left') + ' ' + fmtPlate(total(pl.L, 0)), t('Right') + ' ' + fmtPlate(total(pl.R, 0)), bar && t('Bar {0}', fmtPlate(base))].filter(Boolean).join(' · ')}</p>
    <Rig kind={bar ? 'bar' : 'lever'} L={pl.L} R={pl.R} unit={unit} H={168} mark={mark}
      sel={mirror ? null : side} onPick={s => !mirror && setSide(s)} onRemove={take} />
    <div className="pp-sides" role="group">
      {[['both', t('Both sides')], ['L', t('Left')], ['R', t('Right')]].map(([v, label]) => {
        const on = v === 'both' ? mirror : !mirror && side === v
        return <button key={v} type="button" className={on ? 'on' : ''} aria-pressed={on} onClick={() => chooseSide(v)}>{label}</button>
      })}
    </div>
    <div className="pp-strip">
      {sizes.map(p => <button key={p} type="button" className="pp-plate" aria-label={t('Add') + ' ' + fmtPlate(p) + ' ' + unit} onClick={() => put(p)}>
        <svg viewBox="0 0 40 62" aria-hidden="true"><rect className="rig-plate" x={20 - plateWidth(p, unit) * 0.35} y={31 - 29 * plateDiam(p, unit)}
          width={plateWidth(p, unit) * 0.7} height={58 * plateDiam(p, unit)} rx={Math.min(4, plateWidth(p, unit) * 0.2)} /></svg>
        <b className="num">{fmtPlate(p)}</b>
      </button>)}
    </div>
    {bar && <>
      <div className="pp-bh"><span>{t('Bar ({0})', unit)}</span>
        <button type="button" onClick={() => barsSheet(setBase)}><Icon name="pencil" />{t('Your bars')}</button></div>
      <div className="pp-bars">
        {bars.map(v => <button key={v} type="button" className={'num' + (v === base ? ' on' : '')} aria-pressed={v === base} onClick={() => setBase(v)}>{fmtPlate(v)}</button>)}
        <button type="button" className="add" aria-label={t('Add')} onClick={() => barsSheet(setBase, true)}><Icon name="plus" /></button>
      </div>
    </>}
    <div className="exc-save pp-go">
      <button type="button" className="hm-rb pp-clear" aria-label={t('Clear')} onClick={() => { setPl({ L: [], R: [] }); setMark(null) }}><Icon name="xmark" /></button>
      <button type="button" className="hm-go" onClick={save}><span className="pc"><Icon name="check" /></span><span className="num">{t('Save')} · {fmtNum(sum)} {unit}</span></button>
    </div>
  </div>
}

/** Writes the bar picked on the plate screen onto the exercise (S.barWeights), the way the plate
 *  loading editor does: the type's own weight takes the override off, 0 is "no bar". */
export function saveExerciseBar(exId, v) {
  const ex = exOr(exId)
  useStore.getState().update(s => {
    s.barWeights = s.barWeights || {}
    if (v !== 0 && v === barTypeWeight(s, ex.eq)) delete s.barWeights[ex.id]
    else s.barWeights[ex.id] = v
  })
}

// Your bars: every weight on the bar row, each one typed or stepped, removed, or one more added.
// 0 (no bar) is always there. The list is kept as you go (S.barList); the bar picked on the plate
// screen moves with a weight that changes and goes to no bar with one that is removed.
function barsSheet(setBase, adding = false) {
  if (adding) {
    const list = barListOf(useStore.getState().S)
    const top = Math.max(0, ...list)
    useStore.getState().update(s => { s.barList = withBarList(s, [...list, top + 5 <= 100 ? top + 5 : 7.5]) })
  }
  useUI.getState().openSheet(close => <BarsSheet setBase={setBase} close={close} focusLast={adding} />)
}

function BarsSheet({ setBase, close, focusLast }) {
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const list = barListOf(S)
  const step = S.unit === 'lb' ? 2.5 : 0.5
  const change = (old, v) => {
    update(s => { s.barList = withBarList(s, barListOf(s).map(w => (w === old ? v : w))) })
    setBase(b => (b === old ? v : b))
  }
  const remove = old => {
    update(s => { s.barList = withBarList(s, barListOf(s).filter(w => w !== old)) })
    setBase(b => (b === old ? 0 : b))
  }
  const typed = (old, raw) => {
    const v = Math.round(parseFloat(String(raw).replace(',', '.')) * 100) / 100
    if (v > 0 && v <= (S.unit === 'lb' ? 220 : 100) && v !== old) change(old, v)
  }
  return <div className="pp-bars-sheet">
    <h3>{t('Your bars')}</h3>
    <div className="pp-blist">
      {list.map((w, i) => w === 0
        ? <div key="0" className="pp-brow"><b className="num">0</b><span>{t('No bar')}</span></div>
        : <div key={w} className="pp-brow">
          <button type="button" className="hm-rb" aria-label={t('Decrease')} disabled={w - step <= 0} onClick={() => change(w, Math.round((w - step) * 100) / 100)}><Icon name="minus" /></button>
          <input className="num" inputMode="decimal" defaultValue={fmtPlate(w)} aria-label={t('Bar ({0})', S.unit)}
            autoFocus={focusLast && i === list.length - 1} onFocus={e => e.target.select()}
            onBlur={e => typed(w, e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.target.blur() }} />
          <span>{S.unit}</span>
          <button type="button" className="hm-rb" aria-label={t('Increase')} onClick={() => change(w, Math.round((w + step) * 100) / 100)}><Icon name="plus" /></button>
          <button type="button" className="hm-rb del" aria-label={t('Remove')} onClick={() => remove(w)}><Icon name="trash" /></button>
        </div>)}
    </div>
    <div className="pp-bact">
      <button type="button" className="btn" onClick={() => { close(); barsSheet(setBase, true) }}><Icon name="plus" />{t('Add')}</button>
      <button type="button" className="btn primary" onClick={close}>{t('Done')}</button>
    </div>
  </div>
}
