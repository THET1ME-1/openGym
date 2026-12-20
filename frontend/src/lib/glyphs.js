// Routine glyphs.
//
// Routines used to store a literal emoji in `r.emoji` ('💪', '🦵', …). The
// redesign stores an icon key instead, but the field keeps its name so existing
// synced state stays readable by both builds — no migration, no lost routines.
//
// glyphOf() accepts either form: a known icon key passes through, a legacy emoji
// is mapped, and anything unrecognised falls back to the default.

import { ICON_NAMES } from '../components/Icon.jsx'

export const DEFAULT_GLYPH = 'mcWeightlifting'

// The picker offers glyphs that describe a TRAINING DAY — the split, the kit, or
// the kind of session. Grouped, because a wall of loose icons is a hunt — you scan the group first.
// Fork (owner, 20.12.2026: "too few icons, a different style"): MingCute's filled icons
// (lib/mingcute.js), 34 of them; the first picker's 20 keys are read as their nearest one (OLD_KEYS).
export const GLYPH_GROUPS = [
  { key: 'Strength', items: ['mcWeightlifting', 'mcBarbell', 'mcSquats', 'mcAbs', 'mcBody', 'mcFist', 'mcFlexibility', 'mcFoot'] },
  { key: 'Cardio',   items: ['mcRun', 'mcRun2', 'mcTreadmill', 'mcRowing', 'mcBike', 'mcSwimming', 'mcJump', 'mcWalk', 'mcShoe'] },
  { key: 'Recovery', items: ['mcWarmUp', 'mcWarmUp2', 'mcWarmUp3', 'mcYoga', 'mcLotus', 'mcSleep', 'mcHeartbeat', 'mcHeartbeat2'] },
  { key: 'Drive',    items: ['mcFire', 'mcFlame', 'mcLightning', 'mcStopwatch', 'mcTrophy', 'mcMedal', 'mcTarget', 'mcMountain', 'mcRocket'] },
]
export const GLYPHS = GLYPH_GROUPS.flatMap(g => g.items)

// Fork: a day saved with a key of the first picker shows the MingCute icon nearest to it. The key
// itself stays in the routine until a new icon is picked, so the server and older builds read it.
const OLD_KEYS = {
  figureStrength: 'mcWeightlifting', arm: 'mcFist', abs: 'mcAbs', legs: 'mcSquats', pullup: 'mcBody',
  dumbbell: 'mcBarbell', barbell: 'mcBarbell', kettlebell: 'mcWeightlifting', plate: 'mcBarbell', machine: 'mcRowing',
  figureRun: 'mcRun', bike: 'mcBike', swim: 'mcSwimming', boxing: 'mcFist', timer: 'mcStopwatch',
  stretch: 'mcYoga', moon: 'mcSleep', heart: 'mcHeartbeat', flame: 'mcFire', bolt: 'mcLightning',
  trophy: 'mcTrophy', medal: 'mcMedal', crown: 'mcTrophy', flag: 'mcTarget', star: 'mcMedal', target: 'mcTarget', shield: 'mcFist',
}
export const OLD_PICKER_KEYS = Object.keys(OLD_KEYS)

// Legacy emoji → icon key, so routines created before the redesign keep a
// sensible glyph instead of all collapsing onto the default.
const LEGACY = {
  '💪': 'arm', '🦾': 'arm', '🫸': 'figureStrength', '🫷': 'pullup',
  '🏋️': 'dumbbell', '🏋': 'dumbbell', '🏋️‍♀️': 'dumbbell',
  '🦵': 'legs', '🍑': 'legs',
  '🔥': 'flame', '⚡': 'bolt', '💥': 'bolt', '🧨': 'bolt', '😤': 'flame',
  '🏃': 'figureRun', '🏃‍♀️': 'figureRun', '🚴': 'bike', '🏊': 'swim',
  '🤸': 'stretch', '🧘': 'stretch', '🧘‍♀️': 'stretch',
  '🥊': 'boxing', '🧗': 'pullup', '⛰️': 'figureRun', '🏔️': 'figureRun', '🚀': 'bolt',
  '🎯': 'target', '🏆': 'trophy', '🥇': 'medal', '⭐': 'star', '🌟': 'star',
  '👑': 'crown', '🛡️': 'shield', '⚔️': 'shield', '❤️‍🔥': 'heart',
  '🦍': 'kettlebell', '🐂': 'barbell', '🐻': 'kettlebell', '🦁': 'boxing',
  '🐺': 'figureRun', '🦈': 'swim', '🤖': 'machine',
}

// Every icon key a routine can hold: what the picker offers, what the first picker offered, and
// what an old emoji maps onto. The Coach keeps exactly these when a plan comes back
// (api/coach/core/glyphs.js; coach-parity.test.js holds the two lists together).
export const OLD_PICKER_GLYPHS = ['trophy', 'medal', 'crown', 'flag', 'star']
export const KNOWN_GLYPHS = [...new Set([...GLYPHS, ...OLD_PICKER_GLYPHS, ...OLD_PICKER_KEYS, ...Object.values(LEGACY)])]

export function glyphOf(v) {
  if (!v) return DEFAULT_GLYPH
  if (GLYPHS.includes(v)) return v
  if (OLD_KEYS[v]) return OLD_KEYS[v]
  if (ICON_NAMES.includes(v)) return v
  const old = LEGACY[v] || LEGACY[[...v].filter(c => c !== '️' && c !== '‍')[0]]
  // an old emoji: its key of the first picker, then that key's MingCute icon
  return old ? OLD_KEYS[old] || old : DEFAULT_GLYPH
}
