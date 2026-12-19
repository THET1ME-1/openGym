import { describe, expect, it } from 'vitest'
import { THEME_SEEDS, schemeOf, themeKey, themeSeed, themeMode } from './theme.js'
import { contrast } from './accent.js'

const HEX = /^#[0-9a-f]{6}$/

describe('schemeOf', () => {
  it('builds every token as a hex colour, in both modes', () => {
    for (const mode of ['dark', 'light']) {
      const v = schemeOf(THEME_SEEDS.sage, { mode })
      for (const k of ['--bg', '--bg-el', '--surface', '--surface-2', '--surface-3', '--acc', '--acc-2', '--on-acc', '--cal', '--on-cal', '--chain', '--bead', '--on-chain']) {
        expect(v[k], mode + ' ' + k).toMatch(HEX)
      }
      expect(v['--on-cal-rgb']).toMatch(/^\d+,\d+,\d+$/)
    }
  })

  it('steps the surfaces away from the page: each one lighter in dark, darker in light', () => {
    const d = schemeOf(THEME_SEEDS.lilac, { mode: 'dark' })
    expect(contrast(d['--surface'], '#000000')).toBeGreaterThan(contrast(d['--bg'], '#000000'))
    expect(contrast(d['--surface-2'], '#000000')).toBeGreaterThan(contrast(d['--surface'], '#000000'))
    const l = schemeOf(THEME_SEEDS.lilac, { mode: 'light' })
    expect(contrast(l['--surface-2'], '#ffffff')).toBeGreaterThan(contrast(l['--surface'], '#ffffff'))
  })

  it('the calendar block reads with its ink for every preset and an own grey, both modes', () => {
    for (const seed of [...Object.values(THEME_SEEDS), '#808080', '#0a1f8f', '#ffff00']) {
      for (const mode of ['dark', 'light']) {
        const v = schemeOf(seed, { mode })
        expect(contrast(v['--cal'], v['--on-cal']), seed + ' ' + mode).toBeGreaterThanOrEqual(7)
        expect(contrast(v['--acc'], v['--on-acc']), seed + ' ' + mode + ' button').toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('accent text stands out from the page in light mode, where a pastel would vanish', () => {
    const v = schemeOf(THEME_SEEDS.apricot, { mode: 'light' })
    expect(contrast(v['--acc'], v['--bg'])).toBeGreaterThanOrEqual(3)
    expect(contrast(v['--acc'], v['--surface'])).toBeGreaterThanOrEqual(3)
  })

  it('black background in dark mode puts the page on pure black', () => {
    expect(schemeOf(THEME_SEEDS.ice, { mode: 'dark', amoled: true })['--bg']).toBe('#000000')
    expect(schemeOf(THEME_SEEDS.ice, { mode: 'light', amoled: true })['--bg']).not.toBe('#000000')
  })

  it('vibrant tints the greys with the colour, calm keeps them nearly neutral', () => {
    const vib = schemeOf('#ff6a3d', { mode: 'dark', vibrant: true })['--surface']
    const calm = schemeOf('#ff6a3d', { mode: 'dark', vibrant: false })['--surface']
    expect(vib).not.toBe(calm)
  })
})

describe('themeKey and themeSeed', () => {
  it('a preset of this theme set is itself', () => {
    expect(themeKey({ accent: 'lilac' })).toBe('lilac')
    expect(themeSeed({ accent: 'lilac' })).toBe(THEME_SEEDS.lilac)
  })

  it('an accent from before the new set maps onto its nearest new colour', () => {
    expect(themeKey({ accent: 'lime' })).toBe('sage')
    expect(themeKey({ accent: 'sky' })).toBe('ice')
    expect(themeKey({ accent: 'gold' })).toBe('zest')
    expect(themeKey({})).toBe('sage')
  })

  it('an own colour is used as it is, a broken one falls back to the default', () => {
    expect(themeSeed({ accent: 'custom', accentCustom: '#123abc' })).toBe('#123abc')
    expect(themeKey({ accent: 'custom', accentCustom: 'nope' })).toBe('sage')
  })

  it('wallpaper colours when the phone gives them, the default until it does', () => {
    expect(themeSeed({ accent: 'wallpaper' }, '#7fa0ff')).toBe('#7fa0ff')
    expect(themeSeed({ accent: 'wallpaper' }, null)).toBe(THEME_SEEDS.sage)
  })
})

describe('themeMode', () => {
  it('fixed modes and the system', () => {
    expect(themeMode({ theme: 'light' })).toBe('light')
    expect(themeMode({ theme: 'system' }, { systemDark: false })).toBe('light')
    expect(themeMode({}, {})).toBe('dark')
  })

  it('by time: dark from the evening hour to the morning hour', () => {
    const S = { theme: 'time', themeDarkFrom: 20 * 60, themeLightFrom: 7 * 60 }
    expect(themeMode(S, { minutes: 21 * 60 })).toBe('dark')
    expect(themeMode(S, { minutes: 3 * 60 })).toBe('dark')
    expect(themeMode(S, { minutes: 12 * 60 })).toBe('light')
  })
})
