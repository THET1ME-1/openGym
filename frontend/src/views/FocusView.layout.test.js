// Focus mode ran off the right edge of the phone (#655): nine sets put nine 44 px dots under the
// card, and a grid column grows to its widest child, so the dots (and a long exercise name)
// pushed the card past the screen. Checked in Chrome at 412 px: the card
// ended at 548 px before, inside the 16 px gutter after.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const css = readFileSync(resolve(process.cwd(), 'src/views/FocusView.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const rule = sel => css.match(new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{([^}]*)\\}'))?.[1] || ''

describe('Focus mode stays on the screen (#655)', () => {
  it('keeps its one column no wider than the screen', () => {
    expect(rule('.focus-view')).toMatch(/grid-template-columns:minmax\(0,1fr\)/)
  })

  // Fork: the sets are capsules with what is in each ("50 × 8"), as in the approved mockup. Many
  // of them scroll sideways inside the screen instead of wrapping or pushing the card out.
  it('keeps many set capsules inside the screen, scrolling sideways', () => {
    const row = rule('.focus-dots')
    expect(row).toMatch(/overflow-x:auto/)
    expect(row).toMatch(/min-width:0/)
    // fork: a capsule never shrinks below its text ("Л 12 · П 12"), the row scrolls instead
    expect(rule('.focus-dots button')).toMatch(/flex:1 0 auto/)
    expect(rule('.focus-dots button')).toMatch(/min-width:66px/)
  })

  it('breaks a long exercise or superset name instead of widening the card', () => {
    expect(rule('.focus-card-header h2')).toMatch(/min-width:0/)
    expect(rule('.focus-card-header h2')).toMatch(/overflow-wrap:anywhere/)
    expect(rule('.focus-superset-inline strong')).toMatch(/overflow-wrap:anywhere/)
  })
})
