// Fork: what is on the machine, drawn, as the main picture of the workout screen (approved mockup
// https://claude.ai/artifact/BUUetnU6zPcMqtAh2av2Bz). Flat, in the app's own shapes: plates are
// capsules in the theme colour, the bar a thin line, sleeves and collars capsules, all opaque.
//   <Rig>   a bar or a lever machine side on, plates from the collar outwards, heaviest nearest
//           the middle, their height and width by weight (a 20 or 25 is the tallest).
//   <Stack> a pin-loaded machine: light slabs on top, the pin lifts its slab and all above it.
import { fmtNum, fmtPlate } from '../lib/format.js'
import { t } from '../lib/i18n.js'
import './rig.css'

// A plate's size on the drawing, from its weight in kg (a lb profile's plates are converted).
const KG_PER_LB = 0.45359237
const kgOf = (p, unit) => (unit === 'lb' ? p * KG_PER_LB : p)
const DIAM = [[20, 1], [15, 0.86], [10, 0.7], [5, 0.5], [2.5, 0.42], [2, 0.4], [1.5, 0.37], [1.25, 0.35], [1, 0.33]]
// The owner's pick (variant 4 of the comparison sheet): a plate is a wide slab with its weight on it.
const WIDTH = [[25, 30], [20, 27], [15, 24], [10, 22], [5, 18], [2.5, 15], [1.5, 14], [1, 12]]
const pick = (table, kg, last) => (table.find(([at]) => kg >= at - 0.01) || [0, last])[1]
export const plateDiam = (p, unit) => pick(DIAM, kgOf(p, unit), 0.3)
export const plateWidth = (p, unit) => pick(WIDTH, kgOf(p, unit), 11)
/** A plate drawn: a slab with slightly rounded corners, its weight written on it when it is wide
 *  enough to read. */
export function Plate({ x, y, w, h, p, className = 'rig-plate', ...rest }) {
  return <g className={className} {...rest}>
    <rect x={x} y={y} width={w} height={h} rx={Math.min(6, w / 3)} />
    {w >= 17 && <text className="rig-num" x={x + w / 2} y={y + h / 2}>{fmtPlate(p)}</text>}
  </g>
}

const W = 332, SLEEVE = 112, GAP = 3
const cap = (cls, x, y, w, h, { key, ...extra } = {}) => <rect key={key} className={cls} x={x} y={y} width={w} height={h} rx={Math.min(w, h) / 2} {...extra} />

/**
 * A bar (kind 'bar') or a lever machine (kind 'lever') with plates `L` and `R` on.
 * `H` is the height of a 20 kg plate. With `onRemove` a plate comes off at a tap, with `onPick` a
 * side is chosen at a tap (`sel` lights it). `mark` = [side or 'both', index] is the plate just put on.
 */
export function Rig({ kind = 'bar', L = [], R = [], unit = 'kg', H = 150, sel = null, mark = null, onPick, onRemove }) {
  const h = Math.round(H + 16), cy = h / 2
  const lIn = 2 + SLEEVE, rIn = W - 2 - SLEEVE
  // many plates stay on the sleeve: both sides are narrowed alike
  const need = Math.max(...[L, R].map(side => side.reduce((s, p) => s + plateWidth(p, unit) + GAP, 0)), 1)
  const k = Math.min(1, (SLEEVE - 12) / need)
  const plates = (side, list) => {
    let x = side === 'L' ? lIn - 8 : rIn + 8
    return list.map((p, i) => {
      const w = Math.max(6, plateWidth(p, unit) * k), ph = H * plateDiam(p, unit)
      const x0 = side === 'L' ? x - w : x
      x += side === 'L' ? -(w + GAP) : w + GAP
      const isNew = !!mark && (mark[0] === side || mark[0] === 'both') && mark[1] === i
      return <Plate key={side + i} x={x0} y={cy - ph / 2} w={w} h={ph} p={p}
        className={'rig-plate' + (isNew ? ' new' : '') + (onRemove ? ' tap' : '')}
        style={{ '--from': (side === 'L' ? -16 : 16) + 'px' }}
        {...(onRemove ? { role: 'button', 'aria-label': t('Remove') + ' ' + fmtNum(p) + ' ' + unit, onClick: e => { e.stopPropagation(); onRemove(side, i) } } : {})} />
    })
  }
  const zone = side => onPick
    ? <rect className={'rig-zone' + (sel === side ? ' sel' : '')} x={side === 'L' ? 0 : rIn - 6} y={0} width={SLEEVE + 8} height={h} rx={24}
      role="button" aria-label={side === 'L' ? t('Left') : t('Right')} aria-pressed={sel === side} onClick={() => onPick(side)} />
    : null
  return <svg className="rig" viewBox={`0 0 ${W} ${h}`} aria-hidden={onPick || onRemove ? undefined : 'true'}>
    {zone('L')}{zone('R')}
    {kind === 'lever'
      // a lever machine: an axle and two short arms to the horns, no bar between them
      ? <>{cap('rig-metal', lIn, cy - 3, 64, 6)}{cap('rig-metal', rIn - 64, cy - 3, 64, 6)}{cap('rig-axle', W / 2 - 12, cy - 12, 24, 24)}</>
      : cap('rig-metal', lIn, cy - 2, rIn - lIn, 4)}
    {cap('rig-metal', 2, cy - 5, SLEEVE, 10)}{cap('rig-metal', rIn, cy - 5, SLEEVE, 10)}
    {cap('rig-collar', lIn - 6, cy - 14, 6, 28)}{cap('rig-collar', rIn, cy - 14, 6, 28)}
    {plates('L', L)}{plates('R', R)}
  </svg>
}

/**
 * The weights a pin stack offers around `value`: the machine's own list when it is set
 * (S.stackWeights), else steps of `step` from one step up. Nine slabs, lightest on top.
 */
export function stackWindow(value, step, own = [], count = 9) {
  const list = own.length ? own : null
  if (list) {
    const at = list.reduce((best, w, i) => (Math.abs(w - value) < Math.abs(list[best] - value) ? i : best), 0)
    const lo = Math.max(0, Math.min(at - Math.floor(count / 2), list.length - count))
    return list.slice(lo, lo + count)
  }
  const s = step > 0 ? step : 2.5
  const i0 = Math.max(1, Math.round((Number(value) || 0) / s))
  const lo = Math.max(1, i0 - Math.floor(count / 2))
  return Array.from({ length: count }, (_, j) => Math.round((lo + j) * s * 100) / 100)
}

/** A pin stack: a tap on a slab puts the pin in it. Without `onPick`, a picture only. */
export function Stack({ values, value, unit, onPick }) {
  const pinAt = values.reduce((best, w, i) => (Math.abs(w - value) < Math.abs(values[best] - value) ? i : best), 0)
  const exact = Math.abs(values[pinAt] - value) < 0.001
  if (!onPick) return <div className="rig-stack" aria-hidden="true">
    {values.map((w, i) => <span key={w} className={'rig-slab' + (i < pinAt ? ' on' : '') + (exact && i === pinAt ? ' pin' : '')}><span /><i /><em /></span>)}
  </div>
  return <div className="rig-stack" role="group" aria-label={t('Weight')}>
    {values.map((w, i) => <button type="button" key={w} className={'rig-slab' + (i < pinAt ? ' on' : '') + (exact && i === pinAt ? ' pin' : '')}
      aria-label={fmtNum(w) + ' ' + unit} aria-pressed={exact && i === pinAt} onClick={() => onPick(w)}>
      <span className="num">{fmtNum(w)}</span><i /><em />
    </button>)}
  </div>
}
