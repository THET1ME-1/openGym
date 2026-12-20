// Exercise media kept on the phone (fork, the light Android build): the APK carries no stills or
// animations. Each file is read from the fork's repository (lib/exercises.js MEDIA_REMOTE) the
// first time it is shown and kept in the app's own folder, and from then on it comes from there,
// offline too. The exercises of the plan, the history and the workout in progress are fetched
// ahead, so a workout never waits for the network. A file is about 6 KB (still) or 28 KB (clip):
// the 300 or so exercises a person really does come to some 10 MB.
//
// The list of kept files is saved beside them, so the first render after a start already knows
// what is on the phone; the folder itself is read after that and has the last word.
import { EXIDX, MEDIA_REMOTE, figureOf, isCustomEx, mediaFiles, pictureOf, setMediaResolver } from './exercises.js'

const INDEX_KEY = 'gym_media_kept_v1'
const FOLDER = 'exercise-media'
// Three refusals in a row (offline, the repository unreachable) end the run; the next want or
// the next shown file starts again.
const MAX_FAILURES = 3

/**
 * The store over a folder `fs` ({ list, write, base }), a fetch and a saved `index`
 * ({ read, write }). `resolve(url)` is what lib/exercises.js calls for every media address.
 */
export function createMediaStore({ remote, fs, fetchFn = globalThis.fetch, index, concurrency = 2 }) {
  // the saved list: { base, files } (an older plain list of names reads as files without a base)
  let kept = new Set(), base = null
  try {
    const saved = JSON.parse(index?.read() || '[]')
    kept = new Set(Array.isArray(saved) ? saved : saved.files || [])
    base = Array.isArray(saved) ? null : saved.base || null
  } catch { kept = new Set() }
  let isReady = false
  const queue = [], queued = new Set()
  let running = 0, failures = 0
  const save = () => { try { index?.write(JSON.stringify({ base, files: [...kept] })) } catch { /* the list is a speed-up only */ } }

  const ready = (async () => {
    try { base = await fs.base() } catch { /* the saved base, if any */ }
    try { kept = new Set(await fs.list()); save() } catch { /* keep the saved list */ }
    isReady = true
    pump()
  })()

  function pump() {
    if (!isReady) return
    while (running < concurrency && queue.length && failures < MAX_FAILURES) {
      const name = queue.shift()
      running++
      fetchFn(remote + name)
        .then(r => (r.ok ? r.blob() : Promise.reject(new Error('HTTP ' + r.status))))
        .then(b => fs.write(name, b))
        .then(() => { kept.add(name); failures = 0; save() }, () => { failures++ })
        .finally(() => { running--; queued.delete(name); pump() })
    }
    if (failures >= MAX_FAILURES) { queue.length = 0; queued.clear() }
  }

  function want(names) {
    if (failures >= MAX_FAILURES && !running) failures = 0
    for (const n of names || []) {
      if (!n || kept.has(n) || queued.has(n)) continue
      queued.add(n); queue.push(n)
    }
    pump()
  }

  function resolve(url) {
    if (typeof url !== 'string' || !url.startsWith(remote)) return url
    const name = url.slice(remote.length)
    if (kept.has(name) && base) return base + name
    if (!kept.has(name)) want([name])
    return url
  }

  return { ready, resolve, want, idle: () => isReady && !running && !queue.length, size: () => kept.size }
}

/** The media files of every catalogue exercise in the plan, the history and the workout in progress. */
export function mediaNamesFor(S, index = EXIDX) {
  const ids = new Set()
  ;(S?.routines || []).forEach(r => (r?.ex || []).forEach(e => { if (e?.id) ids.add(e.id) }))
  ;(S?.workouts || []).forEach(w => (w?.entries || []).forEach(e => { if (e?.id) ids.add(e.id) }))
  ;(S?.active?.entries || []).forEach(e => { if (e?.id) ids.add(e.id) })
  const figure = figureOf(S), out = new Set()
  for (const id of ids) {
    // your own exercise with a catalogue picture keeps that picture on the phone too
    const ex = isCustomEx(index[id]) ? pictureOf(index[id]) : index[id]
    if (!ex || isCustomEx(ex)) continue
    const { still, clip } = mediaFiles(ex, figure)
    if (still) out.add(still)
    if (clip) out.add(clip)
  }
  return [...out]
}

// The app's own folder through @capacitor/filesystem
async function phoneFolder() {
  const [{ Filesystem, Directory }, { Capacitor }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/core')])
  const dir = Directory.Data
  const toBase64 = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(b) })
  const listOf = async sub => { try { return (await Filesystem.readdir({ path: FOLDER + '/' + sub, directory: dir })).files.map(f => sub + '/' + (f.name || f)) } catch { return [] } }
  return {
    base: async () => Capacitor.convertFileSrc((await Filesystem.getUri({ path: FOLDER, directory: dir })).uri) + '/',
    list: async () => [...await listOf('still'), ...await listOf('clip')],
    write: async (name, b) => Filesystem.writeFile({ path: FOLDER + '/' + name, data: await toBase64(b), directory: dir, recursive: true }),
  }
}

/**
 * Started by main.jsx in the light build only: every media address goes through the store, and
 * the plan's and the history's media are fetched ahead once the app has settled and again when
 * the plan or the log changes.
 */
// Called before the first render: the resolver is in place at once, from the saved list
export function startMediaOffline(useStore) {
  if (!MEDIA_REMOTE) return null
  const storage = globalThis.localStorage
  let folder = null
  const fs = {
    base: async () => (folder ||= await phoneFolder()).base(),
    list: async () => (folder ||= await phoneFolder()).list(),
    write: async (name, b) => (folder ||= await phoneFolder()).write(name, b),
  }
  const store = createMediaStore({
    remote: MEDIA_REMOTE, fs,
    index: { read: () => storage?.getItem(INDEX_KEY), write: v => storage?.setItem(INDEX_KEY, v) },
  })
  setMediaResolver(store.resolve)
  let tm = null
  const ahead = () => { clearTimeout(tm); tm = setTimeout(() => store.want(mediaNamesFor(useStore.getState().S)), 4000) }
  store.ready.then(ahead)
  useStore.subscribe((s, prev) => {
    if (s.S.routines !== prev.S.routines || s.S.workouts !== prev.S.workouts || s.S.active !== prev.S.active) ahead()
  })
  globalThis.addEventListener?.('online', ahead)
  return store
}
