// Fork: one of your own exercises (the owner's ten from GymUp have no media) may show the picture
// of a catalogue exercise it is like: `picFrom`, that exercise's id. Your own photo or video wins.
import { describe, expect, it } from 'vitest'
import { EXIDX, pictureOf, registerCustom } from './exercises.js'
import { mediaNamesFor } from './media-offline.js'

const ROW = Object.values(EXIDX).find(e => e.eq === 'leverage machine' && e.img && /row/i.test(e.n)).id

describe('a picture from the catalogue for your own exercise', () => {
  it('shows the catalogue exercise it names', () => {
    const mine = { id: 'c1', n: 'Гребная тяга с независимыми рычагами', custom: true, picFrom: ROW }
    registerCustom([mine])
    expect(pictureOf(EXIDX.c1)).toBe(EXIDX[ROW])
    registerCustom([])
  })
  it('none without one, for a catalogue exercise, or for a name that is not in the catalogue', () => {
    registerCustom([{ id: 'c2', n: 'x', custom: true }, { id: 'c3', n: 'y', custom: true, picFrom: 'nope' }])
    expect(pictureOf(EXIDX.c2)).toBe(null)
    expect(pictureOf(EXIDX.c3)).toBe(null)
    expect(pictureOf(EXIDX[ROW])).toBe(null)
    registerCustom([])
  })
  it('a copy kept from before the picture was set shows it too', () => {
    const old = { id: 'c5', n: 'w', custom: true }
    registerCustom([old])
    registerCustom([{ ...old, picFrom: ROW }])
    expect(pictureOf(old)).toBe(EXIDX[ROW])
    registerCustom([])
  })
  it('is kept on the phone like the plan’s own pictures', () => {
    const mine = { id: 'c4', n: 'z', custom: true, picFrom: ROW }
    registerCustom([mine])
    const S = { routines: [{ id: 'r', ex: [{ id: 'c4' }] }], workouts: [], customEx: [mine] }
    const files = mediaNamesFor(S)
    expect(files.some(f => f.startsWith('still/'))).toBe(true)
    registerCustom([])
  })
})
