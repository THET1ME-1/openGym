// The app's colours (fork redesign), built from one seed the way Stowa does it: the page, the
// three surface steps, the accent, the Home calendar block and the ink on it, the tab bar chain.
// The seed is one of the five presets, a colour of the user's own, or the phone's wallpaper
// colour (Android 12+, SystemColorsPlugin.java). The mode is dark, light, the system's, or by the
// clock. "Vibrant" tints the greys with the seed, "calm" keeps them nearly neutral; "black" puts
// the dark page on pure black for OLED screens.
//
// Stored in the synced settings: `accent` (a preset key, 'custom' or 'wallpaper'), `accentCustom`
// ('#rrggbb'), `theme` ('dark' | 'light' | 'system' | 'time'), `themeDarkFrom` / `themeLightFrom`
// (minutes after midnight), `themeCalm`, `themeBlack`. An accent key from before this set (lime,
// sky, …) is read as its nearest new colour, nothing is rewritten.
//
// The maths is OKLCH: lightness is perceptual, so the same L gives the same weight in every hue,
// and a colour out of the sRGB gamut keeps its hue and lightness and gives up chroma.

import { cleanHex, contrast } from './accent.js'

export const THEME_SEEDS = { sage: '#a9dabf', zest: '#d6ec7a', lilac: '#c9bdff', apricot: '#ffc7a3', ice: '#acd8ee' }
export const THEME_NAMES = { sage: 'Sage', zest: 'Lime', lilac: 'Lilac', apricot: 'Apricot', ice: 'Ice' }
export const DEFAULT_THEME = 'sage'
export const WALLPAPER = 'wallpaper'
const LEGACY = { lime: 'sage', sky: 'ice', teal: 'ice', violet: 'lilac', orange: 'apricot', red: 'apricot', pink: 'apricot', gold: 'zest' }

// --- sRGB ⇄ OKLab ⇄ OKLCH ---
const toLin = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const toGam = v => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)

function hexToOklch(hex) {
  const n = parseInt(hex.slice(1), 16)
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map(v => toLin(v / 255))
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return [L, Math.hypot(A, B), (Math.atan2(B, A) * 180) / Math.PI]
}

function oklchToRgb(L, C, H) {
  const h = (H * Math.PI) / 180, A = C * Math.cos(h), B = C * Math.sin(h)
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
}

// A colour inside sRGB at this lightness and hue, giving up chroma until it fits
function oklch(L, C, H) {
  let c = C
  for (let i = 0; i < 24; i++) {
    const rgb = oklchToRgb(L, c, H)
    if (rgb.every(v => v >= -0.0005 && v <= 1.0005)) break
    c *= 0.9
  }
  return '#' + oklchToRgb(L, c, H).map(v => Math.round(Math.min(1, Math.max(0, toGam(Math.min(1, Math.max(0, v))))) * 255).toString(16).padStart(2, '0')).join('')
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const rgbList = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255].join(',') }

/** The CSS custom properties of the theme built from `seed` ('#rrggbb'). */
export function schemeOf(seed, { mode = 'dark', vibrant = true, amoled = false } = {}) {
  const hex = cleanHex(seed) || THEME_SEEDS[DEFAULT_THEME]
  const [L0, C0, H] = hexToOklch(hex)
  const grey = C0 < 0.02
  const tint = grey ? 0 : vibrant ? Math.min(C0 * 0.1, 0.012) : Math.min(C0 * 0.035, 0.004)
  const calL = clamp(L0, 0.8, 0.9)
  const calC = grey ? 0 : vibrant ? clamp(C0 * 1.1, 0, 0.16) : Math.min(C0, 0.16)
  const cal = oklch(calL, calC, H)
  const ink = oklch(0.2, grey ? 0 : Math.min(C0 * 0.15, 0.02), H)
  const dark = mode !== 'light'
  const step = dark
    ? (amoled ? [0, 0.14, 0.2, 0.25, 0.3] : [0.175, 0.2, 0.235, 0.285, 0.335])
    : [0.952, 0.966, 0.995, 0.922, 0.882]
  const [bg, bgEl, surface, surface2, surface3] = step.map((l, i) => (dark && amoled && i === 0 ? '#000000' : oklch(l, tint, H)))

  // Accent: the pastel itself on a dark page; on a light page a deep shade of it for text and buttons
  const deepC = grey ? 0 : clamp(C0 * 1.5, 0.06, 0.15)
  const acc = dark ? cal : oklch(0.5, deepC, H)
  const acc2 = dark ? oklch(calL - 0.08, calC, H) : oklch(0.43, deepC, H)
  const onAcc = dark ? ink : '#ffffff'
  const chain = dark ? oklch(0.955, tint, H) : oklch(0.22, tint, H)
  const bead = dark ? oklch(0.885, tint * 1.4, H) : oklch(0.3, tint * 1.4, H)
  const onChain = dark ? ink : oklch(0.95, tint, H)
  return {
    '--bg': bg, '--bg-el': bgEl, '--surface': surface, '--surface-2': surface2, '--surface-3': surface3,
    '--acc': acc, '--acc-2': acc2, '--on-acc': contrast(acc, onAcc) >= 4.5 ? onAcc : (contrast(acc, '#000000') > contrast(acc, '#ffffff') ? '#000000' : '#ffffff'),
    '--cal': cal, '--on-cal': ink, '--on-cal-rgb': rgbList(ink), '--cal-hi': oklch(0.975, calC * 0.25, H), '--cal-soft': oklch((calL + 0.975) / 2, calC * 0.6, H),
    '--chain': chain, '--bead': bead, '--on-chain': onChain,
    '--knob-ring': contrast('#ffffff', acc) < 1.5 ? 'rgba(0,0,0,.28)' : 'transparent',
  }
}

/** The colour choice to draw: a preset key, 'custom' with a usable colour, 'wallpaper', or the default. */
export function themeKey(S) {
  const k = S?.accent
  if (typeof k === 'string' && Object.hasOwn(THEME_SEEDS, k)) return k
  if (k === WALLPAPER) return WALLPAPER
  if (k === 'custom' && cleanHex(S?.accentCustom)) return 'custom'
  if (typeof k === 'string' && Object.hasOwn(LEGACY, k)) return LEGACY[k]
  return DEFAULT_THEME
}

/** The seed colour: the preset's, the user's own, or the wallpaper's (`wallpaper` from the phone). */
export function themeSeed(S, wallpaper = null) {
  const k = themeKey(S)
  if (k === 'custom') return cleanHex(S.accentCustom)
  if (k === WALLPAPER) return cleanHex(wallpaper) || THEME_SEEDS[DEFAULT_THEME]
  return THEME_SEEDS[k]
}

/** 'dark' or 'light' for the stored mode, the system's preference and the time of day. */
export function themeMode(S, { systemDark = true, minutes = null } = {}) {
  const m = S?.theme
  if (m === 'light' || m === 'dark') return m
  if (m === 'system') return systemDark ? 'dark' : 'light'
  if (m === 'time') {
    const now = minutes ?? (() => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() })()
    const darkFrom = Number.isFinite(S.themeDarkFrom) ? S.themeDarkFrom : 20 * 60
    const lightFrom = Number.isFinite(S.themeLightFrom) ? S.themeLightFrom : 7 * 60
    const inDark = darkFrom > lightFrom ? now >= darkFrom || now < lightFrom : now >= darkFrom && now < lightFrom
    return inDark ? 'dark' : 'light'
  }
  return 'dark'
}

const VARS = Object.keys(schemeOf(THEME_SEEDS.sage))

/** Puts the theme on the page root: data-theme and the colours as inline custom properties. */
export function applyTheme(el, { seed, mode, vibrant = true, amoled = false }) {
  const vars = schemeOf(seed, { mode, vibrant, amoled })
  el.dataset.theme = mode
  for (const k of VARS) el.style.setProperty(k, vars[k])
  return vars
}
