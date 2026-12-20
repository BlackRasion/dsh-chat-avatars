import { portrait, sets, defaultSet } from './sets.js'
import { t } from './locale.js'
import { initial, background, memberKey, isMember } from './art.js'
export { memberKey, isMember } from './art.js'

// Never allocate by roster position. The short mark is visual only, never a storage key.
export function seed(id) {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  return (h ^ (h >>> 16)) >>> 0
}
export const mark = id => seed(id).toString(36).padStart(4, '0').slice(-4).toUpperCase()
export function automatic(theme = defaultSet, id) {
  const hash = seed(id)
  const pool = sets[theme]?.members
  return { ...initial(), design: { theme, seed: pool ? pool[hash % pool.length] : hash } }
}
export const memberStyle = (pair, styles, id) =>
  styles[memberKey(id)] || background(automatic(pair.team, id))

function latest(created, timing, updated) {
  return Math.max(0, ...[created, updated, timing?.active?.through, timing?.active?.since,
    timing?.lastTurnEndedAt].filter(Number.isFinite))
}

// Sort only the editor list. Changing activity must never alter identity or art.
export function recentMembers(space, ids) {
  const times = new Map(space.members?.map(m => [m.id, m.activity]))
  const rows = Array.from(ids, id => {
    const summary = space.summaries?.[id]
    const time = latest(times.get(id), summary?.projectionValues?.subagentTiming, summary?.updatedAt)
    return { id, time }
  })
  return rows.sort((a, b) => b.time - a.time).map(row => row.id)
}

export function roster(space, projections) {
  const queue = new Set(space.sessionIds)
  const members = []
  for (const parent of queue) {
    const entries = projections?.[parent]?.values?.subagentCatalog
    if (!Array.isArray(entries)) continue
    for (const entry of entries) {
      const id = entry?.id
      if (typeof id !== 'string' || !id.trim() || entry.mode === 'external' || queue.has(id)) continue
      queue.add(id)
      const name = [entry.name, entry.label].find(s => typeof s === 'string' && s.trim())
      const timing = projections[id]?.values?.subagentTiming
      members.push({ id, name: name || t('子智能体'), activity: latest(entry.createdAt, timing) })
    }
  }
  return members
}

// Tiny enamel pins. Shape is meaningful even with the color removed.
const pins = [
  ['#8ca6ff','#314acc','M10 0Q11 9 20 10Q11 11 10 20Q9 11 0 10Q9 9 10 0'],
  ['#ffbb54','#cc560e','M11 1A9 9 0 1 0 19 12A8 8 0 0 1 11 1'],
  ['#ff92ad','#c12c67','M10 18C-9 6 6-3 10 6C14-3 29 6 10 18'],
  ['#c491ff','#7325cd','M10 1L18 10L10 19L2 10Z'],
  ['#54d6ef','#075aaa','M1 5L10 9L19 5V11L10 16L1 11Z'],
  ['#ff9277','#d83826','M7 7C2-1 18-1 13 7C21 2 21 18 13 13C18 21 2 21 7 13C-1 18-1 2 7 7'],
].map(([glint,enamel,path]) => ({
  glint,enamel,emblem:'url("data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><path fill="white" d="'+path+'"/></svg>')+'")',
}))

// Keep the familiar four characters. Only ties within this directory need
// a suffix. Sort full IDs so catalog order and UI language cannot break ties.
export function directory(space, pair) {
  const names = new Map(space?.members?.map(({id, name}) => [id, name]))
  for (const key of Object.keys(pair).filter(isMember)) {
    const id = key.slice(memberKey('').length)
    if (!names.has(id)) names.set(id, null)
  }
  const name = id => names.get(id) || t('子智能体')
  const counts = new Map()
  const ambiguous = id => !names.get(id) || counts.get(name(id)) > 1
  const groups = new Map()
  const codes = new Map()
  function register(id) {
    if (codes.has(id)) return false
    const label = name(id)
    counts.set(label, (counts.get(label) || 0) + 1)
    const base = mark(id)
    if (!groups.has(base)) groups.set(base, [])
    const ids = groups.get(base)
    ids.push(id)
    if (ids.length === 1) codes.set(id, base)
    else ids.sort().forEach((key, i) => codes.set(key, base + (i + 1)))
    return ids.length > 1
  }
  for (const id of names.keys()) register(id)
  for (const id of space?.senders || []) register(id)
  const code = id => codes.get(id) || mark(id)
  // Allocate a stable color/shape in the catalog. Each surface separately
  // decides which of these marks actually disambiguate its visible members.
  const signs = new Map()
  const twins = new Map()
  const artGroup = new Map()
  for (const id of codes.keys()) {
    const item = pair[memberKey(id)] || automatic(pair.team, id)
    const key = item.blob || item.preset || portrait(item.design?.theme, item.design?.seed ?? seed(id))
    if (!twins.has(key)) twins.set(key, [])
    const group = twins.get(key)
    group.push(id)
    artGroup.set(id, group)
  }
  for (const group of twins.values()) {
    if (group.length < 2) continue
    group.sort()
    const start = seed(group[0]) % pins.length
    group.forEach((id,i) => signs.set(id,String((start+i) % pins.length)))
  }
  function pinsFor(ids) {
    const seen = new Map()
    const result = new Map()
    for (const id of ids) {
      if (!signs.has(id)) continue
      const group = artGroup.get(id)
      if (!seen.has(group)) seen.set(group, new Set())
      seen.get(group).add(id)
    }
    for (const peers of seen.values()) {
      if (peers.size < 2) continue
      // Long histories can reuse pins. Resolve a tie in the visible subset.
      const used = new Set()
      for (const id of [...peers].sort()) {
        let sign = signs.get(id)
        while (used.size < pins.length && used.has(sign)) sign = String((+sign+1) % pins.length)
        result.set(id,sign)
        used.add(sign)
      }
    }
    return result
  }
  function decorate(button,id) {
    pin(button,signs.get(id))
    button.dataset.mark = code(id)
    button.toggleAttribute('data-ambiguous', ambiguous(id))
  }
  return { register, decorate, pinsFor, ambiguous, ids: names.keys(), code, name, label: id => name(id) + ' · ' + code(id) }
}

export function pin(button, sign) {
  if (button.dataset.sign === sign) return
  if (sign == null) button.removeAttribute('data-sign')
  else button.dataset.sign = sign
  for (const key of Object.keys(pins[0])) button.style.setProperty('--av-'+key,pins[sign]?.[key] || '')
}
