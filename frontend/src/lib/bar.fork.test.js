// Fork: your own bar weights for the plate screen, kept for good and editable one by one.
import { describe, expect, test } from 'vitest'
import { barListOf, withBarList } from './bar.js'

describe('your bar weights', () => {
  test('without a list: no bar and the bars gyms rack, lightest first', () => {
    expect(barListOf({ unit: 'kg' })).toEqual([0, 7.5, 10, 15, 20])
    expect(barListOf({ unit: 'lb' })).toEqual([0, 15, 25, 35, 45])
  })
  test('a saved list is read back for its unit, 0 always there', () => {
    const S = { unit: 'kg', barList: withBarList({ unit: 'kg' }, [9, 20, 12.5]) }
    expect(barListOf(S)).toEqual([0, 9, 12.5, 20])
    expect(barListOf({ ...S, unit: 'lb' })).toEqual([0, 15, 25, 35, 45])
  })
  test('saving keeps the other unit and tidies the list', () => {
    const S = { unit: 'lb', barList: { kg: [0, 9] } }
    const next = withBarList(S, [45, 45, '35', -5, 'x', 33.333, 0])
    expect(next).toEqual({ kg: [0, 9], lb: [0, 33.33, 35, 45] })
  })
  test('an emptied list is just no bar, not the defaults back', () => {
    const S = { unit: 'kg', barList: withBarList({ unit: 'kg' }, []) }
    expect(barListOf(S)).toEqual([0])
  })
})
