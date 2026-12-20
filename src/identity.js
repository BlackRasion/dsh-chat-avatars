import { senders } from './ensemble.js'

// Only DOM bindings carry the full ID. Never use the decorative mark for lookup.
export const reports = new WeakMap()
const selector = '[data-av-role="agent"]:not([hidden]):not([data-turn-process-hidden])'
function matches(root, id) {
  return Array.from(root.querySelectorAll(selector)).filter(row =>
    reports.get(row) === id && row.closest('[data-conversation-session]') === root)
}

export function linkReports(root, signal) {
  let hover, focus, active
  const removed = []
  function clear() {
    for (const el of removed) el.classList.remove('av-related')
    removed.length = 0
    active = undefined
  }
  function sync() {
    const id = hover || focus
    if (id === active) return
    clear()
    if (!id || root.hasAttribute('data-av-quiet')) return
    active = id
    const buttons = Array.from(root.querySelectorAll('.av-live .av-face')).filter(el => senders.get(el) === id)
    const rows = matches(root,id)
    if (!rows.length) return
    for (const el of [...buttons,...rows]) {
      el.classList.add('av-related')
      removed.push(el)
    }
  }
  for (const event of ['pointerover','pointerout','focusin','focusout']) {
    root.addEventListener(event,e => {
      const el = event.endsWith('out') ? e.relatedTarget : e.target
      const face = el?.closest?.('.av-face')
      const id = face?.closest('[data-conversation-session]') === root ? senders.get(face) : undefined
      if (event.startsWith('focus')) { focus = id; if (id) hover = undefined }
      else hover = id
      sync()
    }, {signal})
  }
  signal.addEventListener('abort',clear,{once:true})
  return clear
}
