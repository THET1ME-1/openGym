import { describe, expect, it } from 'vitest'
import { activateCycle, moveCycleDay, arrangeCycle, cycleOf, weekOf, cycleIdsOn, addDays, settleCycle } from './cycle.js'
import { dayState } from './home-calendar.js'
import { addDayToProgram, setProgramDays, placeCopyNextTo } from './programs.js'

// Fork (owner, 20.12.2026): "if I change the days in the plan, why do they change everywhere, even
// the workouts already past?" A change to the week asks which weeks it is for, this one only or
// this one and every one after it; the days already past stay as they went.
const TODAY = '2026-12-17' // Thursday; this week runs Monday 14 to Sunday 20 December
const S = (over = {}) => ({
  routines: [{ id: 'up', name: 'Upper', ex: [] }, { id: 'lg', name: 'Legs', ex: [] }, { id: 'fl', name: 'Full', ex: [] }],
  programs: [{ id: 'p', name: 'P', days: ['up', 'lg', 'fl'] }],
  activeProgramId: 'p', week: {}, dayPlan: {}, workouts: [], queue: null, rotation: null, scheduleMode: null,
  ...over,
})
// Up Mon, Legs Wed, Full Fri; started three weeks ago, Legs done on Wednesday 2 December
const running = () => {
  const s = S({ workouts: [{ id: 'w', d: '2026-12-02', routineIds: ['lg'], entries: [] }] })
  activateCycle(s, 'p', '2026-11-30')
  return s
}
const range = (from, n) => Array.from({ length: n }, (_, i) => addDays(from, i))
const kinds = s => range('2026-11-30', 42).map(iso => [iso, dayState(s, iso, TODAY).kind, (cycleIdsOn(s, iso, TODAY) || []).join()])
const pastOf = s => kinds(s).filter(([iso]) => iso < TODAY)
const nextWeekOf = s => kinds(s).filter(([iso]) => iso >= '2026-12-21' && iso <= '2026-12-27')
const at = (s, iso) => (cycleIdsOn(s, iso, TODAY) || []).join()

const EDITS = [
  ['move Full from Friday to Saturday', (s, o) => moveCycleDay(s, 'p', 2, 5, o.week, o)],
  ['evenly', (s, o) => arrangeCycle(s, 'p', 'even', o.week, o)],
  ['in a row', (s, o) => arrangeCycle(s, 'p', 'row', o.week, o)],
  ['earlier', (s, o) => arrangeCycle(s, 'p', 'earlier', o.week, o)],
  ['later', (s, o) => arrangeCycle(s, 'p', 'later', o.week, o)],
]

// Changes to the program's days (Plan's "+ Day", "Remove from program", moving and copying a day)
const DAY_EDITS = [
  ['a day added', s => { s.routines.push({ id: 'ex', name: 'Extra', ex: [] }); addDayToProgram(s, 'p', 'ex', TODAY) }],
  ['a day taken out', s => setProgramDays(s, 'p', ['up', 'fl'], TODAY)],
  ['a day copied next to another', s => { s.routines.push({ id: 'lg2', name: 'Legs 2', ex: [] }); placeCopyNextTo(s, 'lg', 'lg2', TODAY) }],
]

describe('a change to the program\'s days leaves the days already past alone', () => {
  for (const [name, edit] of DAY_EDITS) {
    it(name, () => {
      const s = running()
      const past = pastOf(s)
      edit(s)
      expect(pastOf(s)).toEqual(past)
      // Plan writes the week back once as it reads it; the past stays, and the next read is the same
      settleCycle(s, 'p', TODAY)
      expect(pastOf(s)).toEqual(past)
      expect(settleCycle(s, 'p', TODAY)).toBe(false)
    })
  }

  it('a day added comes on a day still ahead this week, and on the weeks after', () => {
    const s = running()
    s.routines.push({ id: 'ex', name: 'Extra', ex: [] })
    addDayToProgram(s, 'p', 'ex', TODAY)
    const thisWeek = range('2026-12-17', 4).map(iso => at(s, iso))
    expect(thisWeek).toContain('ex')
    expect(range('2026-12-21', 7).map(iso => at(s, iso))).toContain('ex')
  })

  it('a day taken out leaves the days ahead, this week and after', () => {
    const s = running()
    setProgramDays(s, 'p', ['up', 'fl'], TODAY)
    expect(range('2026-12-17', 25).map(iso => at(s, iso))).not.toContain('lg')
    expect(at(s, '2026-12-16')).toBe('lg')   // Wednesday, already past, stays as it went
  })

  it('a change "this week and after" from a later week still follows a day added now', () => {
    const s = running()
    moveCycleDay(s, 'p', 2, 5, '2026-12-28', { week: '2026-12-28', today: TODAY, scope: 'on' })
    s.routines.push({ id: 'ex', name: 'Extra', ex: [] })
    addDayToProgram(s, 'p', 'ex', TODAY)
    expect(range('2026-12-21', 7).map(iso => at(s, iso))).toContain('ex')
    expect(range('2026-12-28', 7).map(iso => at(s, iso))).toContain('ex')
  })
})

describe('switching programs', () => {
  it('there and back the same day leaves every date as it was', () => {
    const s = running()
    s.programs.push({ id: 'q', name: 'Q', days: ['fl'] })
    const all = kinds(s)
    activateCycle(s, 'q', TODAY)
    activateCycle(s, 'p', TODAY)
    expect(kinds(s)).toEqual(all)
  })

  it('back another day, the program counts from that day', () => {
    const s = running()
    s.programs.push({ id: 'q', name: 'Q', days: ['fl'] })
    activateCycle(s, 'q', '2026-12-15')
    activateCycle(s, 'p', TODAY)
    expect(s.cycles.p.from).toBe(TODAY)
  })

  // Fork (owner, 20.12.2026: "the main thing is that nothing past changes"): a date already past
  // reads the program that ran on it
  const withQ = () => { const s = running(); s.routines.push({ id: 'kb', name: 'Bells', ex: [] }); s.programs.push({ id: 'q', name: 'Q', days: ['kb'] }); return s }

  it('another program picked: the dates before it keep the program that ran then', () => {
    const s = withQ()
    const past = pastOf(s)
    activateCycle(s, 'q', TODAY)
    expect(pastOf(s)).toEqual(past)
    expect(at(s, '2026-12-21')).toBe('kb')
  })

  it('there, and back days later: each stretch of dates keeps its own program', () => {
    const s = withQ()
    const before = kinds(s).filter(([iso]) => iso < '2026-12-07')
    activateCycle(s, 'q', '2026-12-07')
    const q = kinds(s).filter(([iso]) => iso >= '2026-12-07' && iso < '2026-12-14')
    activateCycle(s, 'p', '2026-12-14')
    expect(kinds(s).filter(([iso]) => iso < '2026-12-07')).toEqual(before)
    expect(kinds(s).filter(([iso]) => iso >= '2026-12-07' && iso < '2026-12-14')).toEqual(q)
    expect(at(s, '2026-12-07')).toBe('kb')
    expect(at(s, '2026-12-14')).toBe('up')
  })

  it('the days of a program that ran before change: its dates past stay', () => {
    const s = withQ()
    activateCycle(s, 'q', '2026-12-14')
    const past = pastOf(s)
    setProgramDays(s, 'p', ['fl'], TODAY)
    moveCycleDay(s, 'p', 0, 6, TODAY, { week: TODAY, today: TODAY, scope: 'on' })
    expect(pastOf(s)).toEqual(past)
  })
})

describe('a change to the week leaves the days already past alone', () => {
  for (const [name, edit] of EDITS) {
    for (const scope of ['week', 'on']) {
      it(`${name}, ${scope === 'week' ? 'this week only' : 'this week and after'}`, () => {
        const s = running()
        const past = pastOf(s), next = nextWeekOf(s)
        edit(s, { week: TODAY, today: TODAY, scope })
        expect(pastOf(s)).toEqual(past)
        if (scope === 'week') expect(nextWeekOf(s)).toEqual(next)
        // what is stored reads back the same, so Plan does not write it again on open
        expect(settleCycle(s, 'p', TODAY)).toBe(false)
      })
    }
  }

  it('this week only: the day moves this week, the weeks after keep it', () => {
    const s = running()
    moveCycleDay(s, 'p', 2, 5, TODAY, { week: TODAY, today: TODAY, scope: 'week' })
    expect(at(s, '2026-12-18')).toBe('')
    expect(at(s, '2026-12-19')).toBe('fl')
    expect(at(s, '2026-12-25')).toBe('fl')
    expect(at(s, '2026-12-26')).toBe('')
  })

  it('this week and after: the day moves this week and on, weeks before keep it', () => {
    const s = running()
    moveCycleDay(s, 'p', 2, 5, TODAY, { week: TODAY, today: TODAY, scope: 'on' })
    expect(at(s, '2026-12-19')).toBe('fl')
    expect(at(s, '2026-12-26')).toBe('fl')
    expect(at(s, '2027-01-09')).toBe('fl')
    expect(at(s, '2026-12-11')).toBe('fl')
    expect(at(s, '2026-12-12')).toBe('')
  })

  it('a change for a later week starts with that week', () => {
    const s = running()
    moveCycleDay(s, 'p', 0, 1, '2026-12-28', { week: '2026-12-28', today: TODAY, scope: 'on' })
    expect(at(s, '2026-12-21')).toBe('up')
    expect(at(s, '2026-12-29')).toBe('up')
    expect(at(s, '2027-01-05')).toBe('up')
  })

  it('a day already past does not move, and nothing moves onto one', () => {
    const s = running()
    const before = JSON.stringify(s.cycles)
    moveCycleDay(s, 'p', 0, 4, TODAY, { week: TODAY, today: TODAY, scope: 'on' })   // Monday's Upper
    moveCycleDay(s, 'p', 2, 1, TODAY, { week: TODAY, today: TODAY, scope: 'on' })   // Full onto Tuesday
    expect(JSON.stringify(s.cycles)).toBe(before)
  })

  it('a week already over is as it went', () => {
    const s = running()
    const before = JSON.stringify(s.cycles)
    arrangeCycle(s, 'p', 'later', '2026-12-08', { week: '2026-12-08', today: TODAY, scope: 'on' })
    expect(JSON.stringify(s.cycles)).toBe(before)
  })

  it('two changes in a row: each keeps what came before it', () => {
    const s = running()
    moveCycleDay(s, 'p', 2, 5, TODAY, { week: TODAY, today: TODAY, scope: 'on' })
    moveCycleDay(s, 'p', 0, 1, '2027-01-04', { week: '2027-01-04', today: TODAY, scope: 'on' })
    expect(at(s, '2026-12-11')).toBe('fl')
    expect(at(s, '2026-12-19')).toBe('fl')
    expect(at(s, '2026-12-21')).toBe('up')
    expect(at(s, '2027-01-05')).toBe('up')
    expect(at(s, '2027-01-09')).toBe('fl')
  })

  it('this week only, then "this and after" from that week: the weeks after take that week as it is', () => {
    const s = running()
    moveCycleDay(s, 'p', 1, 3, '2026-12-21', { week: '2026-12-21', today: TODAY, scope: 'week' })
    expect(at(s, '2026-12-24')).toBe('lg')
    arrangeCycle(s, 'p', 'later', '2026-12-21', { week: '2026-12-21', today: TODAY, scope: 'on' })
    expect([at(s, '2026-12-22'), at(s, '2026-12-25'), at(s, '2026-12-26')]).toEqual(['up', 'lg', 'fl'])
    expect([at(s, '2026-12-29'), at(s, '2027-01-01'), at(s, '2027-01-02')]).toEqual(['up', 'lg', 'fl'])
  })

  it('the dial reads the week of its own date', () => {
    const s = running()
    moveCycleDay(s, 'p', 2, 5, TODAY, { week: TODAY, today: TODAY, scope: 'week' })
    const c = cycleOf(s, 'p', TODAY)
    expect(weekOf(s, c, TODAY, TODAY)[5].items.map(x => x.id)).toEqual(['fl'])
    expect(weekOf(s, c, '2026-12-21', TODAY)[4].items.map(x => x.id)).toEqual(['fl'])
  })
})
