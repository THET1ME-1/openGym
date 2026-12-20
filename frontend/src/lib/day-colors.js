// The colour of a training day (fork change): the glyph in the Home calendar, the day card and
// the session list take it. Stored on the routine as `color: '#rrggbb'` (any colour since
// 20.12.2026, never anything but #rrggbb), so a value synced in from elsewhere can never put an
// arbitrary string into CSS. A day without one
// gets the palette in order: the active program's days first in their training order, then the
// rest of the days as the list keeps them, so a new plan comes out coloured without a choice.

import { activeProgramOf } from './programs.js'

export const DAY_PALETTE = ['#f4da57', '#ff8b6b', '#86c3ff', '#7fe0b4', '#b9a5ff', '#ff9fc7', '#e9c79a', '#e8e6df']

// Fork (owner, 20.12.2026: "a full colour picker with hex, the colour saved to use again"): a day
// may wear any colour, but only ever as a plain #rrggbb, so nothing else reaches CSS.
const HEX = /^#[0-9a-f]{6}$/
const isColor = v => typeof v === 'string' && HEX.test(v.toLowerCase())

/** A colour typed by hand ('#fa0', '12AB9C', ' #12ab9c ') as #rrggbb, or null. */
export function normalHex(v) {
  if (typeof v !== 'string') return null
  let h = v.trim().toLowerCase().replace(/^#/, '')
  if (/^[0-9a-f]{3}$/.test(h)) h = [...h].map(c => c + c).join('')
  return /^[0-9a-f]{6}$/.test(h) ? '#' + h : null
}

// Colours kept to use again (S.dayColors), newest first; the palette's own are never in it
const SAVED_MAX = 24
export const savedColorsOf = S => [...new Set((Array.isArray(S?.dayColors) ? S.dayColors : []).filter(isColor).map(c => c.toLowerCase()))]
export function saveColor(s, hex) {
  const c = normalHex(hex)
  if (!c || DAY_PALETTE.includes(c)) return
  s.dayColors = [c, ...savedColorsOf(s).filter(x => x !== c)].slice(0, SAVED_MAX)
}
export function forgetColor(s, hex) {
  const c = normalHex(hex)
  s.dayColors = savedColorsOf(s).filter(x => x !== c)
}

// Hue 0..360, saturation and value 0..1, for the picker's square and hue bar
export function hexToHsv(hex) {
  const n = parseInt(normalHex(hex).slice(1), 16)
  const r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b)
  let h = 0
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  h = Math.round(((h * 60) + 360) % 360 * 100) / 100
  return { h, s: max ? Math.round(d / max * 10000) / 10000 : 0, v: Math.round(max * 10000) / 10000 }
}
export function hsvToHex({ h, s, v }) {
  const f = k => { const x = (k + h / 60) % 6; return v - v * s * Math.max(0, Math.min(x, 4 - x, 1)) }
  return '#' + [f(5), f(3), f(1)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('')
}

// Days in the order the default colours follow
function colorOrder(S) {
  const all = (Array.isArray(S?.routines) ? S.routines : []).map(r => r.id)
  let program = []
  try { program = activeProgramOf(S)?.days || [] } catch { program = [] }
  const first = program.filter(id => all.includes(id))
  return [...new Set([...first, ...all])]
}

export function routineColor(S, id) {
  const stored = (Array.isArray(S?.routines) ? S.routines : []).find(r => r.id === id)?.color
  if (isColor(stored)) return stored.toLowerCase()
  const at = colorOrder(S).indexOf(id)
  return DAY_PALETTE[(at < 0 ? 0 : at) % DAY_PALETTE.length]
}

export function setRoutineColor(s, id, hex) {
  const routine = s.routines.find(r => r.id === id)
  if (routine && isColor(hex)) routine.color = hex.toLowerCase()
}
