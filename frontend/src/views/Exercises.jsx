// The Exercises tab (fork redesign), built from Home's parts so the two read as one app: the
// search in Home's capsule with round buttons beside it, the body parts in one row, then two
// blocks like Home's "Recent": the exercises you have done and the whole catalogue. Type,
// equipment, the equipment profile and list or cards sit in one Filter sheet. views/Library.jsx
// keeps the old screen off the route, for the merges with upstream and the tests that share it.
import { useDeferredValue, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { create } from 'zustand'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { EXDB, BODYPARTS, allExercises, equipmentOf, byCategory, searchExercises, similarExercises } from '../lib/exercises.js'
import { MUSCLE_NAME } from '../lib/muscles.js'
import { activeProfile, exAvailable } from '../lib/equipment.js'
import { bestWeightFor } from '../lib/history.js'
import { fmtNum, fmtDaysAgo, exCount } from '../lib/format.js'
import { t, tn, exerciseNameFor, exerciseNameClass } from '../lib/i18n.js'
import { Thumb } from '../components/Media.jsx'
import { exerciseDetailSheet, addToRoutineSheet, customExSheet } from '../sheets.jsx'
import Icon from '../components/Icon.jsx'
import { tappable, useRevealActiveChip } from '../lib/use-sheet-keyboard.js'
import { useAutoMore } from '../lib/use-auto-more.js'
import { isFav, sortFavouritesFirst, sortYoursFirst, usageOf } from '../lib/favourites.js'
import { yourExercises } from '../lib/library-mine.js'
import './home.css'
import './exercises.css'

// What the Filter sheet sets. Kept for the session, so switching tabs does not lose it.
export const useExFilter = create(() => ({ cat: '', eq: '', showAll: false }))

// The list the filters leave, worked out the way the old Library did: a type or an equipment the
// search or body part has narrowed away is ignored for now, never a dead end.
export function narrowList(base, f, S) {
  const profile = activeProfile(S)
  const { opts: catOpts, on: catOn, list: typed } = byCategory(base, f.cat)
  const usable = profile && !f.showAll ? typed.filter(e => exAvailable(S, e)) : typed
  const eqOpts = equipmentOf(usable)
  const eqOn = eqOpts.includes(f.eq) ? f.eq : ''
  return { list: eqOn ? usable.filter(e => e.eq === eqOn) : usable, catOpts, catOn, eqOpts, eqOn, profile }
}

const capFirst = s => (s ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : s)

function FilterSheet({ base, close }) {
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const f = useExFilter()
  const set = patch => useExFilter.setState(patch)
  const [allEq, setAllEq] = useState(false)
  const [allCat, setAllCat] = useState(false)
  const { list, catOpts, catOn, eqOpts, eqOn, profile } = narrowList(base, f, S)
  const cards = S.exerciseView === 'cards'
  // The most common ones first, the rest one tap away, so the sheet fits a phone and its buttons
  // stay in reach; a choice from the folded part stays visible.
  const fold = (opts, all, on, n) => all ? opts : [...opts.slice(0, n), ...(on && !opts.slice(0, n).includes(on) ? [on] : [])]
  const catShown = fold(catOpts, allCat, catOn, 5)
  const eqShown = fold(eqOpts, allEq, eqOn, 7)
  return <div className="ex-sheet">
    <h3>{t('Filter')}</h3>
    {catOpts.length > 1 && <>
      <h4>{t('Type')}</h4>
      <div className="ex-fchips">
        <button className={!catOn ? 'on' : ''} aria-pressed={!catOn} onClick={() => set({ cat: '' })}>{t('Any type')}</button>
        {catShown.map(x => <button key={x} className={catOn === x ? 'on' : ''} aria-pressed={catOn === x} onClick={() => set({ cat: x })}>{capFirst(t(x))}</button>)}
      </div>
      {catOpts.length > 5 && <button className="ex-morebtn" onClick={() => setAllCat(v => !v)}>{allCat ? t('Show less') : t('Show more')}</button>}
    </>}
    {eqOpts.length > 1 && <>
      <h4>{t('Equipment')}</h4>
      <div className="ex-fchips">
        <button className={!eqOn ? 'on' : ''} aria-pressed={!eqOn} onClick={() => set({ eq: '' })}>{t('Any equipment')}</button>
        {eqShown.map(x => <button key={x} className={eqOn === x ? 'on' : ''} aria-pressed={eqOn === x} onClick={() => set({ eq: x })}>{capFirst(t(x))}</button>)}
      </div>
      {eqOpts.length > 7 && <button className="ex-morebtn" onClick={() => setAllEq(v => !v)}>{allEq ? t('Show less') : t('Show more')}</button>}
    </>}
    {profile && <button className={'ex-switch' + (!f.showAll ? ' on' : '')} role="switch" aria-checked={!f.showAll} onClick={() => set({ showAll: !f.showAll })}>
      <Icon name="kettlebell" /><span className="gr">{f.showAll ? t('Showing all equipment') : t('Showing what you have in "{0}"', profile.name)}</span><span className="tg" />
    </button>}
    <div className="ex-seg">
      <button className={!cards ? 'on' : ''} aria-pressed={!cards} onClick={() => update(s => { s.exerciseView = 'list' })}><Icon name="list" />{t('List')}</button>
      <button className={cards ? 'on' : ''} aria-pressed={cards} onClick={() => update(s => { s.exerciseView = 'cards' })}><Icon name="grid" />{t('Cards')}</button>
    </div>
    <div className="ex-btns">
      <button className="hm-ghost" onClick={() => set({ cat: '', eq: '', showAll: false })}>{t('Reset')}</button>
      <button className="hm-go" onClick={close}><span className="pc"><Icon name="check" /></span>{t('Show {0}', fmtNum(list.length))}</button>
    </div>
  </div>
}

export default function Exercises() {
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const f = useExFilter()
  const [q, setQ] = useState('')
  const [bp, setBp] = useState('')
  const [shown, setShown] = useState(40)
  const [allMine, setAllMine] = useState(false)
  const bpStrip = useRef(null)
  const moreRef = useAutoMore(() => setShown(s => s + 40))
  const cards = S.exerciseView === 'cards'
  const ownCount = (S.customEx || []).filter(c => c && c.id).length
  const everything = useMemo(() => allExercises(S), [S.customEx])
  const byId = useMemo(() => new Map(everything.map(e => [e.id, e])), [everything])

  const base = searchExercises(everything.filter(e => !bp || e.bp === bp), q)
  const { list: narrowed, catOn, eqOn, profile } = narrowList(base, f, S)
  // Favourites float to the top; while searching, the exercises you have logged or planned follow.
  const usage = useMemo(() => (q.trim() ? usageOf(S) : null), [q, S.routines, S.workouts])
  const list = usage ? sortYoursFirst(narrowed, S, usage) : sortFavouritesFirst(narrowed, S)
  const filters = (catOn ? 1 : 0) + (eqOn ? 1 : 0) + (profile && f.showAll ? 1 : 0)
  const searching = !!q.trim()
  const counted = searching || !!bp || filters > 0
  useRevealActiveChip(bpStrip, bp)

  // What comes close under the results once they are all on screen, a beat behind the typing.
  const qLate = useDeferredValue(q)
  const similar = searching && qLate === q && list.length <= shown
    ? similarExercises(everything.filter(e => (!bp || e.bp === bp) && (!profile || f.showAll || exAvailable(S, e))), q, list, list.length ? 12 : 30)
    : []

  // Your exercises: from the log, newest first; the body part narrows them too. Hidden while
  // searching, where the results already put yours first.
  const mineAll = useMemo(() => yourExercises(S), [S.workouts, S.customEx])
  const mine = mineAll.map(m => ({ ...m, ex: byId.get(m.id) })).filter(m => m.ex && (!bp || m.ex.bp === bp))
  const mineShown = allMine ? mine : mine.slice(0, 4)

  const openFilter = () => useUI.getState().openSheet(close => <FilterSheet base={base} close={close} />)
  const create = () => customExSheet(null, ex => exerciseDetailSheet(ex), q.trim())
  const pick = b => { setBp(b); setShown(40); setAllMine(false) }

  const thumb = e => cards ? <Thumb ex={e} /> : <span className="ex-th"><Thumb ex={e} /></span>
  const name = e => <>{isFav(S, e.id) && <Icon name="starFill" className="fav-star" />}{exerciseNameFor(e)}</>
  const row = e => {
    const best = bestWeightFor(S, e.id)
    return <div key={e.id} className="item" {...tappable(() => exerciseDetailSheet(e))}>
      {thumb(e)}
      <div className="grow"><div className={`tt ${exerciseNameClass(e)}`}>{name(e)}</div>
        <div className="ss capitalize">{t(MUSCLE_NAME[e.tg] || e.tg || e.bp)} · {t(e.eq)}</div></div>
      {best > 0 && <span className="tag acc">{fmtNum(best)}</span>}
      <button className="ex-add" aria-label={t('Add to my plan')} onClick={ev => { ev.stopPropagation(); addToRoutineSheet(e) }}><Icon name="plus" /></button>
    </div>
  }

  const title = searching ? exCount(list.length) : bp ? capFirst(t(bp)) : t('All exercises')
  return <div className="home narrow ex">
    <div className="ex-top">
      <label className={'ex-pill' + (counted ? ' has-count' : '')}>
        <span className="fl"><Icon name="magnifier" /></span>
        <input className="input" type="search" enterKeyHint="search" placeholder={t('Search…')} value={q} aria-label={t('Search…')}
          onChange={e => { setQ(e.target.value); setShown(40) }} />
        {counted && <span className="ex-count num" role="status" aria-label={exCount(list.length)}>{fmtNum(list.length)}</span>}
        {q && <button className="ex-clear" onClick={ev => { ev.preventDefault(); setQ(''); setShown(40) }} aria-label={t('Clear')}><Icon name="xmark" /></button>}
      </label>
      <button className="hm-rb" aria-label={t('Filter')} onClick={openFilter}><Icon name="slider" />{filters > 0 && <b className="ex-badge">{filters}</b>}</button>
      <button className="hm-rb" aria-label={t('Create your own exercise')} onClick={create}><Icon name="plus" /></button>
    </div>

    <div className="ex-parts" ref={bpStrip} role="toolbar" aria-label={t('Exercises')}>
      <button className={'chip' + (!bp ? ' on' : '')} aria-pressed={!bp} onClick={() => pick('')}>{t('All')}</button>
      <button className="chip mus" onClick={() => nav('/muscles')}><Icon name="figureStrength" />{capFirst(t('By muscle'))}</button>
      {BODYPARTS.map(b => <button key={b} className={'chip' + (bp === b ? ' on' : '')} aria-pressed={bp === b} onClick={() => pick(b)}>{capFirst(t(b))}</button>)}
    </div>

    {!searching && mine.length > 0 && <section className="hm-rec ex-mine">
      <div className="rh"><span>{t('Your exercises')}</span>
        {mine.length > 4 && <button onClick={() => setAllMine(v => !v)}>{allMine ? t('Show less') : t('All {0}', mine.length)}</button>}</div>
      {mineShown.map(({ ex: e, last, n }) => {
        const best = bestWeightFor(S, e.id)
        return <button key={e.id} className="hm-ri" onClick={() => exerciseDetailSheet(e)}>
          <span className="ex-th"><Thumb ex={e} /></span>
          <span className="l"><b className={exerciseNameClass(e)}>{name(e)}</b><small>{fmtDaysAgo(last)} · {tn('{0} workout', '{0} workouts', n)}</small></span>
          {best > 0 && <span className="r"><b className="num">{fmtNum(best)} {S.unit}</b><small>{t('best')}</small></span>}
        </button>
      })}
    </section>}

    <section className="hm-rec ex-all">
      <div className="rh"><span>{title}</span>{!searching && <span className="ex-n num">{fmtNum(list.length)}</span>}</div>
      {!searching && !bp && <div className="ex-sub lib-count">{ownCount
        ? tn('{1} animated exercises + 1 of your own', '{1} animated exercises + {0} of your own', ownCount, EXDB.length)
        : t('{0} exercises with animations', EXDB.length)}</div>}
      <div className={'list' + (cards ? ' ex-grid' : '')}>
        {list.slice(0, shown).map(row)}
      </div>
      {list.length === 0 && !similar.length && <div className="ex-empty">{t('No match')}</div>}
      {similar.length > 0 && <>
        <div className="ex-sim similar-label">{list.length ? t('Similar exercises') : t('No exact match. These come close:')}</div>
        <div className={'list' + (cards ? ' ex-grid' : '')}>{similar.map(row)}</div>
      </>}
      {list.length > shown && <button ref={moreRef} className="hm-ghost ex-more" onClick={() => setShown(s => s + 40)}>{t('Show more')}</button>}
      {searching && <button className="hm-ghost ex-more" onClick={create}><Icon name="plus" />{t('Create “{0}”', q.trim())}</button>}
    </section>
  </div>
}
