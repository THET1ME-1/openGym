// The phone's wallpaper colour (fork redesign): Android 12 and later build their own palette from
// the wallpaper, and SystemColorsPlugin.java hands its pastel accent to the page. null anywhere
// else (an older Android, the iPhone, a browser), and the colour list then offers no such choice.
// The last answer is kept on this device, so the theme is right from the first frame.

import { useEffect, useState } from 'react'
import { MOBILE } from './mobile.js'
import { cleanHex } from './accent.js'
import { themeSeed } from './theme.js'

const KEY = 'og_wallpaper_color'
const cached = () => { try { return cleanHex(localStorage.getItem(KEY)) } catch { return null } }

/** The theme's colour as '#rrggbb' for what draws outside the page: the rest alert, widgets, Live Activity. */
export const nativeAccent = S => themeSeed(S, cached())

async function ask() {
  if (!MOBILE) return null
  try {
    const { Capacitor, registerPlugin } = await import('@capacitor/core')
    if (Capacitor.getPlatform() !== 'android') return null
    const { accent } = await registerPlugin('SystemColors').get()
    const hex = cleanHex(accent)
    try { if (hex) localStorage.setItem(KEY, hex); else localStorage.removeItem(KEY) } catch { /* private mode */ }
    return hex
  } catch { return null }
}

/** The wallpaper colour, asked again whenever the app comes back to the front (a new wallpaper). */
export function useWallpaperColor() {
  const [hex, setHex] = useState(cached)
  useEffect(() => {
    let live = true
    const refresh = () => { if (!document.hidden) ask().then(c => { if (live) setHex(c) }) }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => { live = false; document.removeEventListener('visibilitychange', refresh) }
  }, [])
  return hex
}
