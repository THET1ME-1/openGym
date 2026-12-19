import { describe, expect, it } from 'vitest'
import { DAY_PALETTE, routineColor, setRoutineColor } from './day-colors.js'

const S = (over = {}) => ({
  routines: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }],
  programs: [{ id: 'p', name: 'P', days: ['c', 'a'] }],
  activeProgramId: 'p',
  ...over,
})

describe('routineColor', () => {
  it('uses the colour stored on the day', () => {
    expect(routineColor(S({ routines: [{ id: 'a', color: '#86c3ff' }] }), 'a')).toBe('#86c3ff')
  })

  it('without a stored colour, gives each day of the active program the palette in its training order', () => {
    expect(routineColor(S(), 'c')).toBe(DAY_PALETTE[0])
    expect(routineColor(S(), 'a')).toBe(DAY_PALETTE[1])
  })

  it('a day outside the active program follows the order of all days, after the program', () => {
    expect(routineColor(S(), 'b')).toBe(DAY_PALETTE[2])
  })

  it('ignores a stored value that is not a six-digit hex', () => {
    const s = S({ routines: [{ id: 'a', color: 'url(x)' }], programs: [], activeProgramId: null })
    expect(routineColor(s, 'a')).toBe(DAY_PALETTE[0])
  })

  it('an unknown id still gets a colour, never undefined', () => {
    expect(DAY_PALETTE).toContain(routineColor(S(), 'nope'))
  })
})

describe('setRoutineColor', () => {
  it('writes a palette colour onto the day', () => {
    const s = S()
    setRoutineColor(s, 'b', DAY_PALETTE[3])
    expect(s.routines.find(r => r.id === 'b').color).toBe(DAY_PALETTE[3])
  })

  it('refuses a colour from outside the palette', () => {
    const s = S()
    setRoutineColor(s, 'b', '#123456')
    expect(s.routines.find(r => r.id === 'b').color).toBeUndefined()
  })
})
