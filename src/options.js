import { t } from './locale.js'
// Both the editor and the chat menu render these at 20–22 px.
// Draw each hand once so the palms meet at the same height.
const outline = d => `<path d="${d}"/>`
const tint = d => `<path fill="currentColor" fill-opacity=".15" d="${d}"/>`
const pair = half => half + `<g transform="translate(24 0) scale(-1 1)">${half}</g>`

const icons = {
  tap: outline('M4 8.4a5.2 5.2 0 1 1 10 0') +
    tint('M7.2 15V7.35a1.8 1.8 0 0 1 3.6 0v4l6.4 1.3a3.8 3.8 0 0 1 3 4.4l-.4 2.2a3.5 3.5 0 0 1-3.4 2.8h-5.6Q8.4 22 7 20.4l-3.8-4.6c-1.3-1.6.6-3.8 2.4-2.3Z') +
    outline('M10.8 11.35V14m3.4-1.85v2.4'),
  echo: pair(outline('M4.6 5a11 11 0 0 0 0 14M7.5 8a6 6 0 0 0 0 8')) +
    '<path fill="currentColor" stroke="none" d="M12 7Q12.7 11.3 16.3 12Q12.7 12.7 12 17Q11.3 12.7 7.7 12Q11.3 11.3 12 7Z"/>',
  duet: outline('M9 17V7.3q0-1.5 1.5-1.8l8-1.8q2-.4 2 1.6V15M9 10l11.5-2.5') +
    tint('M9 17.2a3.1 2.7-18 1 1-5.9 1.9 3.1 2.7-18 1 1 5.9-1.9ZM20.5 14.7a3.1 2.7-18 1 1-5.9 1.9 3.1 2.7-18 1 1 5.9-1.9Z'),
  five: outline('M12 1.5v2M6 3.2l1.3 1.6M18 3.2l-1.3 1.6') +
    pair(tint('M1.7 17.1 3.4 15l-.7-4.4c-.3-1.9 2.1-2.4 2.7-.6l.6 1.8L8.4 7.5c.8-1.5 2.8-.9 2.5.9L9.8 15q-.3 1.9-2.2 3.7L5 21.6') +
      outline('M6 11.8 6.5 14')),
  visit: tint('M12 21C7 17.4 2.25 13.7 2.25 8.6c0-5.6 6.8-7.2 9.75-2.8 2.95-4.4 9.75-2.8 9.75 2.8C21.75 13.7 17 17.4 12 21Z') +
    outline('M7.6 10v.6m8.8-.6v.6M10.4 12.7q1.6 1.7 3.2 0'),
  stop: '<rect x="5" y="5" width="14" height="14" rx="3.3" fill="currentColor" stroke="none"/>',
  pat: tint('M21 6h-3l-3.9-1.9c-1-.5-2.1-.6-3.2-.5l-6.7.9c-2 .3-2 3.2.1 3.3l7.5.1-2.7 1c-1.9.8-1.1 3.6 1 3l6.3-1.5q1.7-.4 2.6-.4h2') +
    outline('M5 21c.2-7 13.8-7 14 0M2.5 12l1.5 1.5M21.5 12 20 13.5'),
  wave: outline('M2 12h2.5Q6 12 6.5 10l1-3q1.5-5 3 5t3 5l1-3q.5-2 2-2H22m-3.5-3.5L22 12l-3.5 3.5'),
  relay: tint('M2.8 10.2 20 3q1.5-.6 1.2 1.1l-4.9 16q-.5 1.7-1.8.4L10 15l-7.2-3Q1 11.2 2.8 10.2Z') + outline('M10 15l5.6-6'),
  edit: outline('m4 16-1 5 5-1L21 7l-4-4Zm10-10 4 4'),
}

export function actionIcon(kind) {
  return `<svg class="av-action-icon" viewBox="0 0 24 24" aria-hidden="true">${icons[kind]}</svg>`
}

export function optionsPanel(root, origin, items, choose, closed) {
  const panel = document.createElement('div')
  panel.className = 'av-options'
  panel.popover = 'auto'
  panel.setAttribute('role', 'group')
  panel.setAttribute('aria-label', t('头像操作'))
  if (origin.dataset.who === 'agent' && origin.title) {
    const label = document.createElement('bdi')
    label.textContent = origin.title
    panel.append(label)
  }
  for (const [label, kind] of items) {
    const button = document.createElement('button')
    button.type = 'button'
    button.dataset.action = kind
    button.innerHTML = actionIcon(kind)
    button.append(t(label))
    button.onclick = () => choose(kind)
    panel.append(button)
  }
  const container = origin.closest('.av-roster') || root
  container.append(panel)
  panel.onbeforetoggle = e => {
    if (e.newState === 'closed') queueMicrotask(() => closed(panel))
  }
  panel.onkeydown = event => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    panel.hidePopover()
    origin.focus({ preventScroll: true })
  }
  panel.showPopover()
  const r = origin.getBoundingClientRect()
  const w = panel.offsetWidth, h = panel.offsetHeight
  const center = r.x + r.width / 2
  const bounds = root.getBoundingClientRect()
  const lower = Math.max(6, bounds.left + 6)
  const upper = Math.min(innerWidth, bounds.right) - w - 6
  const left = Math.max(6, Math.min(upper, Math.max(lower, center - w / 2)))
  const below = r.top < h + 14 || r.bottom + h + 14 < Math.min(innerHeight, bounds.bottom)
  panel.style.left = left + 'px'
  panel.style.top = Math.max(6, below ? r.bottom + 11 : r.top - h - 11) + 'px'
  panel.dataset.side = below ? 'bottom' : 'top'
  panel.style.setProperty('--tip', Math.max(18, Math.min(w - 18, center - left)) + 'px')
  panel.querySelector('button').focus({ preventScroll: true })
  return panel
}
