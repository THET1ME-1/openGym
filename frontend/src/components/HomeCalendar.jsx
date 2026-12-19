import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import Icon from './Icon.jsx'
import { t, tn } from '../lib/i18n.js'
import { DAYS, MONTHS, MONTHS_LONG, fmtDate } from '../lib/format.js'
import { monthGrid } from '../lib/home-calendar.js'
import { routineColor } from '../lib/day-colors.js'
import { glyphOf } from '../lib/glyphs.js'

// Home's month calendar (fork redesign). The block is sticky with the height of its folded week;
// a spacer under it holds the rest of the month's height, and the block is clipped from below as
// the page scrolls, so its bottom edge travels exactly with the content under it. The cells are
// moved by apply(): the week of the selected day stays, the other weeks run down (or up) their
// own column into it and fade. Let go half way and the page settles on the month or the week.

const PAD = 12, Y0 = 90, Y_END = 76, BOTTOM = 14

const eio = x => (x < 0.5 ? 4 * x * x * x : 1 - ((-2 * x + 2) ** 3) / 2)
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const lerp = (a, b, x) => a + (b - a) * x

// A glyph with a dark rim under it, readable on any pastel: two copies of the icon stacked
function HaloIcon({ name }) {
  return <span className="i2 halo"><Icon name={name} className="h" /><Icon name={name} className="f" /></span>
}

function Cell({ st, sel, S, setRef, left }) {
  if (!st) return <div ref={setRef} className="cell k-out" style={{ left }} aria-hidden="true" />
  const routine = S.routines.find(r => r.id === st.routineIds[0])
  const glyph = routine && st.kind !== 'moved' && st.kind !== 'noted' ? glyphOf(routine.emoji) : null
  const plain = st.kind === 'done' || st.kind === 'today'
  const badge = st.kind === 'noted' ? 'note' : st.kind === 'moved' ? 'chevronRight' : st.meas
  const cls = 'cell k-' + st.kind + (st.kind === 'today' && !glyph ? ' k-free' : '') + (glyph ? ' g' : '') + (sel ? ' sel' : '')
  return <div ref={setRef} className={cls} style={{ left, ...(routine ? { '--dc': routineColor(S, routine.id) } : null) }}
    role="button" tabIndex={0} data-iso={st.iso} aria-label={fmtDate(st.iso, true)} aria-pressed={sel}>
    <span className="n">{st.day}</span>
    {glyph && (plain ? <Icon name={glyph} /> : <HaloIcon name={glyph} />)}
    {badge && <span className="sat"><Icon name={badge} /></span>}
  </div>
}

export default function HomeCalendar({ S, today, sel, onSelect }) {
  const [ym, setYm] = useState(() => ({ y: +today.slice(0, 4), m: +today.slice(5, 7) - 1 }))
  const [width, setWidth] = useState(0)
  const box = useRef(null), cal = useRef(null), mark = useRef(null), cellsEl = useRef(null)
  const cellRefs = useRef([])
  const geo = useRef(null)

  const grid = useMemo(() => monthGrid(S, ym.y, ym.m, today), [S, ym.y, ym.m, today])

  // Geometry from the block's width: the cell is a seventh of the row, at most 44
  const c = width ? Math.min(44, Math.floor((width - PAD * 2 - 6 * 4) / 7)) : 40
  const gx = width ? (width - PAD * 2 - 7 * c) / 6 : 4
  const pitch = c + 5
  const hExp = Y0 + grid.rows * pitch - 5 + BOTTOM, hCol = Y_END + c + BOTTOM
  const inMonth = iso => iso && +iso.slice(0, 4) === ym.y && +iso.slice(5, 7) - 1 === ym.m
  const keepIso = inMonth(sel) ? sel : inMonth(today) ? today : null
  const keepRow = keepIso ? Math.floor((grid.offset + +keepIso.slice(8) - 1) / 7) : 0
  geo.current = { c, pitch, hExp, hCol, range: hExp - hCol, keepRow }

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    setWidth(el.clientWidth)
    return () => ro.disconnect()
  }, [])

  // Scroll position → fold progress → cell positions
  useLayoutEffect(() => {
    const stickTop = () => parseFloat(getComputedStyle(box.current).top) || 8
    const startAt = () => mark.current.getBoundingClientRect().top + window.scrollY - stickTop()
    const progress = () => clamp((window.scrollY - startAt()) / geo.current.range)
    let last = -1
    const apply = force => {
      if (!cal.current) return
      const g = geo.current, p = progress()
      if (!force && p === last) return
      last = p
      cal.current.style.setProperty('--p', p.toFixed(4))
      cal.current.classList.toggle('col', p > 0.5)
      const visible = g.hExp - g.range * p
      cal.current.style.clipPath = `inset(0 0 ${(g.hExp - visible).toFixed(2)}px 0 round 30px)`
      const floor = visible - BOTTOM - g.c
      const keepY = Math.min(lerp(Y0 + g.keepRow * g.pitch, Y_END, p), floor)
      cellRefs.current.forEach((el, i) => {
        if (!el) return
        const r = Math.floor(i / 7), k = i % 7
        if (r === g.keepRow) { el.style.transform = `translate3d(0,${keepY}px,0)`; el.style.opacity = 1; el.style.zIndex = 2; return }
        const delay = Math.min(0.025 * k + 0.05 * (Math.abs(r - g.keepRow) - 1), 0.3)
        const q = eio(clamp((p - delay) / 0.7))
        let y = lerp(Y0 + r * g.pitch, keepY, q)
        if (r > g.keepRow) y = Math.min(y, floor)
        el.style.transform = `translate3d(0,${y.toFixed(2)}px,0) scale(${(1 - 0.6 * q).toFixed(3)})`
        el.style.opacity = (1 - clamp((q - 0.5) / 0.45)).toFixed(3)
        el.style.zIndex = 1
      })
    }
    // Settle only once the finger is off the screen: a slow drag pauses without scroll events too
    let frame = 0, settle = 0, settling = false, touching = false
    const snap = () => {
      const p = progress()
      if (p <= 0.001 || p >= 0.999 || settling || touching) return
      if (document.body.style.position === 'fixed') return
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
      settling = true
      window.scrollTo({ top: p < 0.5 ? 0 : startAt() + geo.current.range, behavior: 'smooth' })
      setTimeout(() => { settling = false }, 600)
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; apply(false) })
      clearTimeout(settle); settle = setTimeout(snap, 160)
    }
    const down = () => { touching = true; clearTimeout(settle) }
    const up = () => { touching = false; clearTimeout(settle); settle = setTimeout(snap, 160) }
    apply(true)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('touchstart', down, { passive: true })
    window.addEventListener('touchend', up, { passive: true })
    window.addEventListener('touchcancel', up, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('touchstart', down)
      window.removeEventListener('touchend', up)
      window.removeEventListener('touchcancel', up)
      cancelAnimationFrame(frame); clearTimeout(settle)
    }
  })

  // The page has to be tall enough for the month to fold all the way
  useEffect(() => {
    const tail = document.getElementById('hm-tail')
    if (!tail || !mark.current) return
    tail.style.height = '0px'
    const stick = parseFloat(getComputedStyle(box.current).top) || 8
    const need = mark.current.getBoundingClientRect().top + window.scrollY - stick + geo.current.range + window.innerHeight - document.documentElement.scrollHeight
    tail.style.height = Math.max(0, Math.ceil(need)) + 'px'
  })

  const go = dir => {
    const d = new Date(ym.y, ym.m + dir, 1)
    setYm({ y: d.getFullYear(), m: d.getMonth() })
    const el = cellsEl.current
    if (el) { el.style.setProperty('--sx', dir * 18 + 'px'); el.classList.remove('swap'); void el.offsetWidth; el.classList.add('swap') }
  }
  const expand = () => window.scrollTo({ top: 0, behavior: 'smooth' })
  // A sideways swipe over the open month turns it: further than 56 px, and more across than down,
  // so a scroll of the page that drifts a little never changes the month
  const swipe = useRef(null)
  const onTouchStart = e => { const p = e.touches?.[0]; swipe.current = p ? { x: p.clientX, y: p.clientY } : null }
  const onTouchEnd = e => {
    const s = swipe.current, p = e.changedTouches?.[0]
    swipe.current = null
    if (!s || !p || cal.current?.classList.contains('col')) return
    const dx = p.clientX - s.x, dy = p.clientY - s.y
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1)
  }
  const pick = e => {
    const el = e.target.closest('.cell[data-iso]')
    if (el) onSelect(el.dataset.iso)
  }
  const key = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset?.iso) { e.preventDefault(); onSelect(e.target.dataset.iso) } }

  const done = grid.cells.filter(x => x?.kind === 'done').length
  const row = grid.cells.slice(keepRow * 7, keepRow * 7 + 7)
  const firstDay = row.find(Boolean), lastDay = [...row].reverse().find(Boolean)
  const todayCol = inMonth(today) ? (grid.offset + +today.slice(8) - 1) % 7 : -1

  return <>
    <div ref={mark} />
    <section ref={box} className="hm-calbox" style={{ height: hCol }} aria-label={t(MONTHS_LONG[ym.m]) + ' ' + ym.y}>
      <div ref={cal} className="hm-cal" style={{ height: hExp, '--c': c + 'px', '--p': 0 }} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <div className="hm-chead">
          <span className="ic"><Icon name="calendar" /></span>
          <button className="hm-ctitle" onClick={() => cal.current?.classList.contains('col') && expand()}>
            <span className="m">{t(MONTHS_LONG[ym.m])}</span>
            <span className="ss">
              <span className="s1">{ym.y} · {done ? tn('{0} workout', '{0} workouts', done) : t('No workouts this month')}</span>
              <span className="s2">{firstDay && lastDay ? `${firstDay.day}–${lastDay.day} ${t(MONTHS[ym.m])}` : ''}</span>
            </span>
          </button>
          <div className="hm-arrows">
            <button onClick={() => go(-1)} aria-label={t('Previous month')}><Icon name="chevronLeft" /></button>
            <button onClick={() => go(1)} aria-label={t('Next month')}><Icon name="chevronRight" /></button>
          </div>
          <button className="hm-expand" onClick={expand} aria-label={t('Expand')}><Icon name="chevronDown" /></button>
        </div>
        <div className="hm-letters">
          {grid.order.map((d, k) => <span key={d} className={k === todayCol ? 'on' : ''} style={{ left: PAD + k * (c + gx), width: c }}>{t(DAYS[d])}</span>)}
        </div>
        <div ref={cellsEl} className="hm-cells" onClick={pick} onKeyDown={key}>
          {grid.cells.map((st, i) => <Cell key={ym.y + '-' + ym.m + '-' + i} st={st} sel={st?.iso === sel} S={S}
            left={PAD + (i % 7) * (c + gx)} setRef={el => { cellRefs.current[i] = el }} />)}
        </div>
      </div>
    </section>
    <div style={{ height: hExp - hCol }} />
  </>
}
