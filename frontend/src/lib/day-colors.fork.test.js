import { describe, expect, it } from 'vitest'
import { routineColor, setRoutineColor, savedColorsOf, saveColor, forgetColor, normalHex, hexToHsv, hsvToHex, DAY_PALETTE } from './day-colors.js'

// Fork (owner, 20.12.2026): "why so few colours? I want a full colour picker with hex, and the
// colour saved so I can use it again"
const S = (over = {}) => ({ routines: [{ id: 'a', name: 'A', ex: [] }, { id: 'b', name: 'B', ex: [] }], ...over })

describe('a day takes any colour', () => {
  it('a hex of its own is kept, in lower case', () => {
    const s = S()
    setRoutineColor(s, 'a', '#12AB9C')
    expect(routineColor(s, 'a')).toBe('#12ab9c')
  })

  it('what is not a colour is never written, and never read into CSS', () => {
    const s = S()
    for (const bad of ['red', '#12ab9', '#12ab9cz', 'url(x)', '#12ab9c;background:red', null, 42]) setRoutineColor(s, 'a', bad)
    expect(s.routines[0].color).toBe(undefined)
    expect(routineColor(S({ routines: [{ id: 'a', color: 'url(x)' }] }), 'a')).toBe(DAY_PALETTE[0])
  })

  it('a hex typed with three digits or without # is read as the colour it means', () => {
    expect(normalHex('#fa0')).toBe('#ffaa00')
    expect(normalHex('12ab9c')).toBe('#12ab9c')
    expect(normalHex(' #12AB9C ')).toBe('#12ab9c')
    expect(normalHex('#12ab9')).toBe(null)
  })
})

describe('saved colours', () => {
  it('a colour saved comes first, once, and is there for every day', () => {
    const s = S()
    saveColor(s, '#112233')
    saveColor(s, '#445566')
    saveColor(s, '#112233')
    expect(savedColorsOf(s)).toEqual(['#112233', '#445566'])
  })

  it('a palette colour is not saved twice, a colour forgotten leaves, the days that wear it keep it', () => {
    const s = S()
    saveColor(s, DAY_PALETTE[1])
    expect(savedColorsOf(s)).toEqual([])
    saveColor(s, '#112233')
    setRoutineColor(s, 'a', '#112233')
    forgetColor(s, '#112233')
    expect(savedColorsOf(s)).toEqual([])
    expect(routineColor(s, 'a')).toBe('#112233')
  })

  it('at most 24 are kept, the oldest go', () => {
    const s = S()
    for (let i = 0; i < 30; i++) saveColor(s, '#0000' + String(i).padStart(2, '0'))
    expect(savedColorsOf(s)).toHaveLength(24)
    expect(savedColorsOf(s)[0]).toBe('#000029')
  })

  it('a stored list with junk in it reads only its colours', () => {
    expect(savedColorsOf({ dayColors: ['#112233', 'x', null, '#112233', '#ABCDEF'] })).toEqual(['#112233', '#abcdef'])
  })
})

describe('the picker works in hue, saturation and value', () => {
  it('round trips a colour', () => {
    for (const hex of ['#ff8b6b', '#86c3ff', '#000000', '#ffffff', '#12ab9c', '#7f7f7f']) expect(hsvToHex(hexToHsv(hex))).toBe(hex)
  })
  it('reads the pure hues', () => {
    expect(hexToHsv('#ff0000')).toEqual({ h: 0, s: 1, v: 1 })
    expect(hsvToHex({ h: 120, s: 1, v: 1 })).toBe('#00ff00')
    expect(hsvToHex({ h: 240, s: 1, v: 0.5 })).toBe('#000080')
  })
})
