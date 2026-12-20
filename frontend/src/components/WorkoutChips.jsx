import { useEffect, useRef } from 'react'
import Icon from './Icon.jsx'
import { exOr } from '../lib/exercises.js'
import { exerciseNameText } from '../lib/format.js'
import { exerciseChips, unitSetCount } from '../lib/exercise-chips.js'
import { revealChip } from '../lib/use-sheet-keyboard.js'
import { t, exerciseNameFor } from '../lib/i18n.js'

// The chip row at the top of a running workout (#323, the "coloured dots" of #163): one numbered
// chip per exercise, a superset as one chip, filled as far as it is done (empty, half, full), so
// the state reads without the colour too. The current one wears the accent ring. A tap jumps
// there; what "there" means is the view's call (onPick), since Cards, List and Focus each go to
// an exercise differently.
//
// The row has one fixed height whatever happens in it, so ticking a set or typing a weight never
// moves the page under your thumb, and it scrolls sideways on its own (the .chips strip rules in
// index.css), never the page.
// Functions, so each word is a literal t() call the string checks can see.
const STATE_WORD = { done: () => t('Finished'), partial: () => t('Started'), todo: () => t('Not started yet') }

// Fork: with `named`, a tab per exercise in place of the numbered chip (the owner picked idea A of
// the mockup "Ряд упражнений сверху"): its name over two lines at most and "1 из 3" under it;
// done is the theme colour, started has a strip filling along its foot, the current one is light.
function NamedTab({ c, entries, label, onPick }) {
  const { done, total } = unitSetCount(entries, c.unit)
  const name = c.unit.map(idx => shortName(exOr(entries[idx].id))).join(' + ')
  return <button type="button" className={'wtab ' + c.state + (c.current ? ' cur' : '')}
    data-unit-key={c.key} aria-current={c.current ? 'step' : undefined} aria-label={label} onClick={() => onPick(c)}>
    <b>{c.unit.length > 1 && <Icon name="link" />}{name}</b>
    <small className="num">{t('{0} of {1}', done, total)}</small>
    {c.state === 'partial' && !c.current && total > 0 && <span className="wtab-fill" style={{ width: (done / total * 100) + '%' }} />}
  </button>
}
// The name as the screen heading writes it (exerciseNameFor, not the Title Case of the labels),
// without its trailing "(…)" detail, which never fits a tab; the first letter raised.
const shortName = ex => {
  const n = exerciseNameFor(ex)
  const cut = n.replace(/\s*\([^)]*\)\s*$/, '') || n
  return cut.charAt(0).toUpperCase() + cut.slice(1)
}

export default function WorkoutChips({ entries, cur, onPick, named = false }) {
  const strip = useRef(null)
  const chips = exerciseChips(entries, cur)
  const curKey = chips.find(c => c.current)?.key
  // Keep the current chip in view along the strip, as the filter strips do (useRevealActiveChip):
  // after a tap, a swipe to the next card, or the marker moving on. Only the strip scrolls.
  useEffect(() => {
    const el = strip.current
    const chip = el?.querySelector?.('[aria-current]')
    if (chip) revealChip(el, chip)
  }, [curKey, chips.length])
  if (!chips.length) return null
  return <nav ref={strip} className={named ? 'wtabs' : 'chips wchips'} aria-label={t('Exercises in this workout')}>
    {chips.map(c => {
      const names = c.unit.map(idx => exerciseNameText(exOr(entries[idx].id))).join(' + ')
      const label = c.unit.length > 1
        ? t('Superset {0}: {1} ({2})', c.n, names, STATE_WORD[c.state]())
        : t('Exercise {0}: {1} ({2})', c.n, names, STATE_WORD[c.state]())
      if (named) return <NamedTab key={c.key} c={c} entries={entries} label={label} onPick={onPick} />
      return <button key={c.key} type="button" className={'wchip ' + c.state + (c.current ? ' cur' : '')}
        data-unit-key={c.key} aria-current={c.current ? 'step' : undefined} aria-label={label} title={names}
        onClick={() => onPick(c)}>
        <span>{c.n}</span>{c.unit.length > 1 && <Icon name="link" />}
      </button>
    })}
  </nav>
}
