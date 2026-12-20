// Fork: the owner's own exercises brought over from GymUp (перенос/convert.py keeps them as custom
// exercises with the ids gymup-<number>) came without pictures: GymUp's backup names its photo
// files and leaves the files on the phone. Each is given the catalogue exercise it is (picFrom,
// lib/exercises.js pictureOf), matched by the movement, the machine and the grip:
const GYMUP = {
  1010: ['Горизонтальная тяга слитными рычагами', '1350'],             // lever seated row
  1003: ['Гребная тяга с независимыми рычагами', '3096'],              // lever alternating narrow grip seated row (plate loaded)
  1005: ['Жим с независимыми рукоятками', '0577'],                     // lever chest press
  1004: ['Жим плеч независимыми рычагами в тренажёре', '0603'],        // lever shoulder press
  1012: ['Вертикальный жим слитными рычагами в тренажёре', '1455'],    // lever chest press v. 2
  1018: ['Жим в наклоне слитными рычагами в тренажёре', '1299'],       // lever incline chest press
  1054: ['Вертикальная тяга с независимыми рукоятками', '1870'],       // lever lateral pulldown (plate loaded)
  1064: ['Тяга грифа к подбородку', '0120'],                           // barbell upright row
  397: ['Косые скручивания на наклонной скамье', '2523'],              // decline twisting sit up
}
const key = s => String(s || '').trim().toLowerCase().replace(/ё/g, 'е')
const BY_ID = new Map(Object.entries(GYMUP).map(([n, [, id]]) => ['gymup-' + n, id]))
const BY_NAME = new Map(Object.values(GYMUP).map(([name, id]) => [key(name), id]))

/** The custom exercises with a catalogue picture on each one from GymUp that has none: no photo
 *  or video of its own, no picture picked. The same array when nothing changes. */
export function withGymupPictures(list) {
  if (!Array.isArray(list)) return list
  let changed = false
  const out = list.map(c => {
    // picFrom false is "No picture", chosen on the exercise's page: it stays that way
    if (!c || c.picFrom != null || c.media || c.url) return c
    const pic = BY_ID.get(c.id) || BY_NAME.get(key(c.n))
    if (!pic) return c
    changed = true
    return { ...c, picFrom: pic }
  })
  return changed ? out : list
}
