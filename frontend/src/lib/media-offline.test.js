import { describe, expect, it, vi } from 'vitest'
import { createMediaStore, mediaNamesFor } from './media-offline.js'

const REMOTE = 'https://example.test/media/'
const blob = () => new Blob(['x'])
// an in-memory folder and a list of what is in it, as the phone keeps them
function setup({ have = [], fail = () => false } = {}) {
  const files = new Map(have.map(n => [n, blob()]))
  const fs = {
    list: vi.fn(async () => [...files.keys()]),
    write: vi.fn(async (name, b) => { files.set(name, b) }),
    base: vi.fn(async () => 'local://media/'),
  }
  const fetchFn = vi.fn(async url => (fail(url) ? { ok: false, status: 404 } : { ok: true, blob: async () => blob() }))
  const memory = { v: JSON.stringify(have) }
  const index = { read: () => memory.v, write: v => { memory.v = v } }
  return { files, fs, fetchFn, index, store: createMediaStore({ remote: REMOTE, fs, fetchFn, index }) }
}
const settle = () => new Promise(r => setTimeout(r, 0))
const drain = async store => { for (let i = 0; i < 20; i++) { await settle(); if (store.idle()) break } }

describe('media kept on the phone', () => {
  it('a file already kept is read from the phone, at once, from the list saved last time', async () => {
    const { store } = setup({ have: ['still/0001.webp'] })
    expect(store.resolve(REMOTE + 'still/0001.webp')).toBe(REMOTE + 'still/0001.webp') // no local base yet
    await store.ready
    expect(store.resolve(REMOTE + 'still/0001.webp')).toBe('local://media/still/0001.webp')
  })

  it('a file not kept yet is shown from the repository and fetched once to keep', async () => {
    const { store, fetchFn, files } = setup()
    await store.ready
    expect(store.resolve(REMOTE + 'clip/0002.mp4')).toBe(REMOTE + 'clip/0002.mp4')
    store.resolve(REMOTE + 'clip/0002.mp4')
    await drain(store)
    expect(fetchFn).toHaveBeenCalledTimes(1)
    expect(files.has('clip/0002.mp4')).toBe(true)
    expect(store.resolve(REMOTE + 'clip/0002.mp4')).toBe('local://media/clip/0002.mp4')
  })

  it('the next start reads a kept file from the phone before the folder has even been looked at', () => {
    const memory = { v: JSON.stringify({ base: 'local://media/', files: ['still/0001.webp'] }) }
    const fs = { list: () => new Promise(() => {}), write: vi.fn(), base: () => new Promise(() => {}) }
    const store = createMediaStore({ remote: REMOTE, fs, fetchFn: vi.fn(), index: { read: () => memory.v, write: v => { memory.v = v } } })
    expect(store.resolve(REMOTE + 'still/0001.webp')).toBe('local://media/still/0001.webp')
  })

  it('anything else passes through untouched', async () => {
    const { store } = setup()
    await store.ready
    expect(store.resolve('blob:abc')).toBe('blob:abc')
    expect(store.resolve(null)).toBe(null)
  })

  it('wants a whole set ahead, skipping what is kept, and remembers it for the next start', async () => {
    const { store, fetchFn, index } = setup({ have: ['still/0001.webp'] })
    await store.ready
    store.want(['still/0001.webp', 'still/0002.webp', 'clip/0002.mp4'])
    await drain(store)
    expect(fetchFn.mock.calls.map(c => c[0]).sort()).toEqual([REMOTE + 'clip/0002.mp4', REMOTE + 'still/0002.webp'])
    expect(JSON.parse(index.read()).files.sort()).toEqual(['clip/0002.mp4', 'still/0001.webp', 'still/0002.webp'])
    expect(JSON.parse(index.read()).base).toBe('local://media/')
  })

  it('a file the phone lost is fetched again: the folder, not the saved list, has the last word', async () => {
    const { store, files } = setup({ have: ['still/0001.webp'] })
    files.delete('still/0001.webp')
    await store.ready
    expect(store.resolve(REMOTE + 'still/0001.webp')).toBe(REMOTE + 'still/0001.webp')
  })

  it('three refusals in a row stop the run, the next want tries again', async () => {
    const { store, fetchFn } = setup({ fail: () => true })
    await store.ready
    store.want(['still/1.webp', 'still/2.webp', 'still/3.webp', 'still/4.webp', 'still/5.webp'])
    await drain(store)
    // two at a time: the run ends with the third refusal, the one already on its way aside
    const asked = fetchFn.mock.calls.length
    expect(asked).toBeLessThan(5)
    store.want(['still/5.webp'])
    await drain(store)
    expect(fetchFn.mock.calls.length).toBe(asked + 1)
  })
})

describe('mediaNamesFor', () => {
  it('the stills and clips of every exercise in the plan, the history and the workout in progress', () => {
    const S = {
      routines: [{ ex: [{ id: '0025' }] }],
      workouts: [{ entries: [{ id: '0043' }] }],
      active: { entries: [{ id: '0032' }] },
    }
    const names = mediaNamesFor(S)
    expect(names).toEqual(expect.arrayContaining(['still/0025.webp', 'clip/0025.mp4', 'still/0043.webp', 'clip/0043.mp4', 'still/0032.webp', 'clip/0032.mp4']))
    expect(new Set(names).size).toBe(names.length)
  })
})
