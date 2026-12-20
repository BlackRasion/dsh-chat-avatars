import { portrait, sets, defaultSet } from './sets.js'

// Original miniature landscapes. The editor and message rows use the same artwork.
function scene(top, bottom, drawing) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
    <defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs>
    <rect width="120" height="120" fill="url(#s)"/>${drawing}</svg>`
  return 'data:image/svg+xml,' + encodeURIComponent(svg)
}

export const art = {
  '日落': scene('#ff9866', '#ffedac', `
    <circle cx="47" cy="50" r="26" fill="#fff5cb"/>
    <path d="M0 91Q33 53 52 68T120 46V120H0" fill="#ea724b"/>
    <path d="M0 60Q24 56 56 81T120 89V120H0" fill="#b23c47"/>
    <path d="M0 108Q36 102 67 81T120 64V120H0" fill="#502a48"/>
    <path d="M70 30q5 0 7 4 1-5 7-6m-3 15q4 0 6 3 2-4 6-4" fill="none" stroke="#59243b" stroke-width="2" stroke-linecap="round"/>`),
  '潮汐': scene('#17385a', '#60d2c9', `
    <path d="M67 13a25 25 0 1 0 22 36 23 23 0 0 1-22-36" fill="#fff3c1"/>
    <path d="M31 28q1 6 6 7-5 1-6 7-1-6-6-7 5-1 6-7M90 19l1 4 4 1-4 1-1 4-1-4-4-1 4-1" fill="white"/>
    <path d="M0 75Q20 50 49 66T120 64V120H0" fill="#93ead5"/>
    <path d="M0 84Q16 99 57 76T120 68V120H0" fill="#158593"/>
    <path d="M0 78Q21 65 60 89T120 75V120H0" fill="#133e5b"/>
    <path d="M0 111Q25 115 65 96T120 98V120H0" fill="#0c273f"/>`),
  '青峰': scene('#c2e0ad', '#fff5bf', `
    <circle cx="77" cy="40" r="19" fill="#fffbcf"/>
    <path fill="#679a71" d="M0 80L43 23 130 108V120H0"/>
    <path fill="#f0f6ce" d="M23 50L43 23 66 45 45 38 42 46 36 42"/>
    <path fill="#246358" d="M0 112L91 48 120 78V120H0"/>
    <path fill="#123e41" d="M0 63L97 120H0"/>`),
  '星球': scene('#4c3889', '#e9a7ee', `
    <circle cx="60" cy="60" r="31" fill="#ffd6a6"/>
    <path fill="#f092a1" d="M29 60a31 31 0 0 0 60 11Q50 84 29 60"/>
    <ellipse cx="60" cy="60" rx="55" ry="12" transform="rotate(-24 60 60)" fill="none" stroke="#fff3db" stroke-width="5"/>
    <path fill="white" d="M25 17q0 9 9 9-9 0-9 9 0-9-9-9 9 0 9-9M95 76l2 7 7 2-7 2-2 7-2-7-7-2 7-2"/>`),
}

export const memberKey = id => 'member:' + id
export const isMember = key => key.startsWith(memberKey(''))
export const defaults = { user: '日落', assistant: '潮汐' }
export const initial = preset => ({ preset, x: 50, y: 50, zoom: 1, ratio: 1 })

// Apply defaults only to missing preferences, before the editor fills in placeholders.
export function workspaceDefaults(pair) {
  const team = pair.team ?? defaultSet
  const teamLead = pair.teamLead ?? (sets[team]?.lead != null && !pair.assistant)
  return { ...pair, team, teamLead }
}

// The set can temporarily supply the main portrait without replacing personal artwork.
export function avatar(pair, role) {
  const set = sets[pair.team]
  if (role === 'assistant' && pair.teamLead && set?.lead != null) {
    return { ...initial(), design: { theme: pair.team, seed: set.samples[set.lead] } }
  }
  return pair[role]
}

// Position as a fraction of excess width/height keeps every preview in sync.
export function size({ ratio, zoom }) {
  return [Math.max(1, ratio) * zoom, Math.max(1, 1 / ratio) * zoom]
}

export function background(item, url = item.design ? portrait(item.design.theme, item.design.seed) : art[item.preset]) {
  const [w, h] = size(item)
  return `url("${url}") ${item.x}% ${item.y}% / ${w * 100}% ${h * 100}% no-repeat`
}

// Retain one URL per live Blob across crop, zoom and editor tab changes.
export function artwork() {
  const urls = new Map()
  function release(keep = new Set()) {
    for (const [blob, url] of urls) {
      if (keep.has(blob)) continue
      URL.revokeObjectURL(url)
      urls.delete(blob)
    }
  }
  function styles(pair) {
    release(new Set(Object.values(pair).map(item => item?.blob)))
    const result = {}
    for (const role of [...Object.keys(defaults), ...Object.keys(pair).filter(isMember)]) {
      const preset = defaults[role]
      const item = avatar(pair, role) || initial(preset)
      if (item.blob && !urls.has(item.blob)) urls.set(item.blob, URL.createObjectURL(item.blob))
      result[role] = background(item, urls.get(item.blob))
    }
    return result
  }
  return { styles, release }
}

// One workspace-wide silhouette for both people, independent of image cropping.
export const appearance = {
  diameter: { min: 24, max: 80, value: 28, unit: 'px' },
  agent: { min: 20, max: 44, value: 26, unit: 'px' },
  radius: { min: 0, max: 50, value: 50, unit: '%' },
}

export function applyAppearance(element, values = {}) {
  for (const [name, spec] of Object.entries(appearance)) {
    const n = values[name]
    const value = Number.isInteger(n) && n >= spec.min && n <= spec.max ? n : spec.value
    element.style.setProperty('--av-' + name, value + spec.unit)
  }
}

// Keep the same source point under the cursor unless a crop edge gets in the way.
export function zoomAt(item, target, x = 0.5, y = 0.5) {
  const zoom = Math.max(1, Math.min(4, Math.round(target * 100) / 100))
  if (item.zoom === zoom) return item
  const scale = zoom / item.zoom
  const [w, h] = size(item)
  function anchor(span, offset, point) {
    if (span * scale <= 1) return 50
    const shift = scale * (span - 1) * offset + (scale - 1) * point * 100
    return Math.min(100, Math.max(0, shift / (span * scale - 1)))
  }
  return { ...item, zoom, x: anchor(w, item.x, x), y: anchor(h, item.y, y) }
}
