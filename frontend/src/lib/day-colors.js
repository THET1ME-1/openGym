// The colour of a training day (fork change): the glyph in the Home calendar, the day card and
// the session list take it. Stored on the routine as `color: '#rrggbb'`, one of DAY_PALETTE, so a
// value synced in from elsewhere can never put an arbitrary string into CSS. A day without one
// gets the palette in order: the active program's days first in their training order, then the
// rest of the days as the list keeps them, so a new plan comes out coloured without a choice.

import { activeProgramOf } from './programs.js'

export const DAY_PALETTE = ['#f4da57', '#ff8b6b', '#86c3ff', '#7fe0b4', '#b9a5ff', '#ff9fc7', '#e9c79a', '#e8e6df']

const isPaletteColor = v => typeof v === 'string' && DAY_PALETTE.includes(v.toLowerCase())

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
  if (isPaletteColor(stored)) return stored.toLowerCase()
  const at = colorOrder(S).indexOf(id)
  return DAY_PALETTE[(at < 0 ? 0 : at) % DAY_PALETTE.length]
}

export function setRoutineColor(s, id, hex) {
  const routine = s.routines.find(r => r.id === id)
  if (routine && isPaletteColor(hex)) routine.color = hex.toLowerCase()
}
