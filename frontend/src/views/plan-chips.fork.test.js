import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

// Fork: the colour dots of a program chip on Plan twice took a short class of another screen,
// `.st` (stats.css, size containment: the dots squeezed to slivers) and `.sw` (the switch of
// Settings: a grey pad under them). Their class is Plan's own and no other style sheet styles it.
const SRC = join(import.meta.dirname, '..')
const cssFiles = dir => readdirSync(dir).flatMap(f => {
  const p = join(dir, f)
  return statSync(p).isDirectory() ? cssFiles(p) : p.endsWith('.css') ? [p] : []
})

describe('program chip dots on Plan', () => {
  it('use a class of their own', () => {
    const jsx = readFileSync(join(SRC, 'views/PlanDial.jsx'), 'utf8')
    expect(jsx).toContain('<span className="pl-dots">')
  })

  it('no other style sheet styles that class', () => {
    const other = cssFiles(SRC).filter(p => !p.endsWith('views/plan.css') && /\.pl-dots\b/.test(readFileSync(p, 'utf8')))
    expect(other).toEqual([])
  })

  it('the dots keep their size in the chip', () => {
    const css = readFileSync(join(SRC, 'views/plan.css'), 'utf8')
    expect(css).toMatch(/\.pl-dots\{display:flex;flex:none\}/)
    expect(css).toMatch(/\.pl-dots i\{flex:none;width:16px;height:16px/)
  })
})
