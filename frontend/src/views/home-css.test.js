// Home's calendar (fork): the layer of day cells spans the whole block, its header included. When
// it took touches itself it sat over the month arrows and the expand button, and on the phone not
// one of them answered (19.12.2026). The layer lets touches through; only the cells take them.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync(new URL('./home.css', import.meta.url), 'utf8')
const rule = sel => css.match(new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{([^}]*)\\}'))?.[1] || ''

describe('home.css: the calendar header stays tappable', () => {
  it('the full-size layer of cells lets touches through', () => {
    expect(rule('.hm-cells')).toMatch(/inset:0/)
    expect(rule('.hm-cells')).toMatch(/pointer-events:none/)
  })

  it('the day cells take them back, the empty ones before the 1st do not', () => {
    expect(rule('.hm-cells .cell')).toMatch(/pointer-events:auto/)
    expect(rule('.hm-cells .cell.k-out')).toMatch(/pointer-events:none/)
  })
})
