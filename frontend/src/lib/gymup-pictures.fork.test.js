// Fork: the owner's own exercises brought over from GymUp (перенос/convert.py keeps them as
// gymup-<number>) had no picture; each gets the catalogue exercise it is, at the start.
import { describe, expect, it } from 'vitest'
import { withGymupPictures } from './gymup-pictures.js'

describe('pictures for the exercises from GymUp', () => {
  it('each of them gets its catalogue picture, by its number', () => {
    const out = withGymupPictures([{ id: 'gymup-1010', n: 'Горизонтальная тяга слитными рычагами', custom: true }])
    expect(out[0].picFrom).toBe('1350')
  })
  it('or by its name, when the import gave it another number', () => {
    const out = withGymupPictures([{ id: 'c42', n: 'тяга грифа к подбородку', custom: true }])
    expect(out[0].picFrom).toBe('0120')
  })
  it('a photo of your own, or a picture you picked, stays', () => {
    const own = { id: 'gymup-1003', n: 'Гребная тяга с независимыми рычагами', custom: true, media: { kind: 'image', hash: 'h' } }
    const picked = { id: 'gymup-1005', n: 'Жим с независимыми рукоятками', custom: true, picFrom: '1455' }
    const out = withGymupPictures([own, picked])
    expect(out[0].picFrom).toBeUndefined()
    expect(out[1].picFrom).toBe('1455')
  })
  it('"No picture" picked on the page stays no picture', () => {
    const list = [{ id: 'gymup-1064', n: 'Тяга грифа к подбородку', custom: true, picFrom: false }]
    expect(withGymupPictures(list)).toBe(list)
  })
  it('nothing to do: the same list back', () => {
    const list = [{ id: 'c1', n: 'Something else', custom: true }]
    expect(withGymupPictures(list)).toBe(list)
  })
})
