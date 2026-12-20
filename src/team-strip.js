import { pin } from './team.js'
import { t } from './locale.js'

// The dock has a definite width, independent of its contents. Measure it
// instead of the viewport so a DSH split view behaves like a narrow screen.
export function teamStrip(bar, team, createSeat, stop) {
  const dock = document.createElement('div')
  dock.className = 'av-dock'
  dock.append(bar)
  const more = document.createElement('button')
  more.type = 'button'
  more.className = 'av-more'
  const counter = document.createTextNode('')
  more.append(counter)
  const panel = document.createElement('div')
  panel.className = 'av-roster'
  panel.popover = 'auto'
  panel.setAttribute('role', 'group')
  panel.setAttribute('aria-label', t('团队动态'))
  more.popoverTargetElement = panel
  const toggle = document.createElement('button')
  toggle.type = 'button'
  toggle.className = 'av-toggle'
  toggle.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg>'
  bar.append(more, panel, toggle)
  let collapsed = false
  function setCollapsed(value) {
    collapsed = value
    bar.classList.toggle('av-collapsed', value)
    toggle.setAttribute('aria-expanded', !value)
    toggle.title = t(value ? '展开协作栏' : '收起协作栏')
    toggle.setAttribute('aria-label', toggle.title)
  }
  setCollapsed(false)
  toggle.onclick = () => {
    stop()
    if (panel.matches(':popover-open')) panel.hidePopover()
    setCollapsed(!collapsed)
    fit()
  }
  let entries = [], directory
  const copies = new Map()
  function populate() {
    const bounds = bar.getBoundingClientRect()
    panel.style.left = Math.max(8, Math.min(innerWidth - 328, bounds.right - 320)) + 'px'
    panel.style.bottom = innerHeight - bounds.top + 8 + 'px'
    panel.style.maxHeight = Math.max(80, bounds.top - 20) + 'px'
    const keep = new Set(entries)
    for (const [card, copy] of copies) {
      if (keep.has(card)) continue
      copy.node.remove()
      copies.delete(card)
    }
    const pins = directory.pinsFor(entries.map(card => card.id))
    entries.forEach((card, i) => {
      if (!copies.has(card)) copies.set(card, createSeat(card.id))
      const copy = copies.get(card)
      pin(copy.icon,pins.get(card.id))
      copy.icon.title = card.icon.title
      copy.icon.setAttribute('aria-label', card.icon.getAttribute('aria-label'))
      if (copy.styles !== card.styles) {
        copy.styles = card.styles
        copy.icon.firstChild.style.background = card.icon.firstChild.style.background
      }
      copy.identify(card.name, card.code)
      copy.show(card.node.dataset.phase)
      if (panel.children[i] !== copy.node) panel.insertBefore(copy.node, panel.children[i] || null)
    })
  }
  panel.onbeforetoggle = e => {
    if (e.newState === 'open') populate()
  }
  // DSH also handles Escape. Close only the innermost open layer.
  bar.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !panel.matches(':popover-open') || panel.querySelector('.av-options')) return
    e.preventDefault()
    e.stopPropagation()
    panel.hidePopover()
    more.focus({preventScroll:true})
  })
  panel.ontoggle = () => {
    if (!panel.matches(':popover-open')) {
      copies.clear()
      panel.replaceChildren()
    }
  }
  function fit() {
    if (!dock.isConnected) return
    const available = dock.clientWidth - bar.firstElementChild.offsetWidth - toggle.offsetWidth - 32
    const size = parseFloat(getComputedStyle(dock).getPropertyValue('--av-agent')) || 26
    const count = entries.length
    const compact = count > 4 || available < count * (size + 126)
    const fold = count > 8 || available < count * (size + 16)
    const limit = collapsed ? 0 : fold ? Math.max(0, Math.min(4, Math.floor((available - 54) / (size + 16)))) : count
    team.classList.toggle('av-compact', compact)
    const pins = directory.pinsFor(entries.slice(0,limit).map(card => card.id))
    entries.forEach(({node,icon,id}, i) => {
      pin(icon,pins.get(id))
      node.hidden = i >= limit
      if (team.children[i] !== node) team.insertBefore(node, team.children[i] || null)
    })
    more.hidden = count <= limit
    if (!more.hidden) {
      const text = '+' + (count - limit)
      if (counter.data !== text) counter.data = text
      const done = entries.filter(card => card.exit === 'completed').length
      const hint = t('查看所有成员') + ' · ' + count + (done ? ' · ' + t('已完成') + ' ' + done : '')
      if (more.title !== hint) {
        more.title = hint
        more.setAttribute('aria-label', hint)
      }
    }
    if (panel.matches(':popover-open')) {
      if (more.hidden) panel.hidePopover()
      else populate()
    }
  }
  const observer = new ResizeObserver(fit)
  // Keep senders in their working seats during takeoff. Only blockers move up.
  const priority = {waiting:0, error:1, completed:2, settling:2, working:2}
  return {
    speaker(card) {
      return card.node.hidden ? more : card.icon
    },
    update(target, cards, names) {
      directory = names
      if (dock.parentNode !== target) {
        target.prepend(dock)
        observer.observe(dock)
      }
      entries = Array.from(cards.values()).sort((a,b) =>
        priority[a.node.dataset.phase] - priority[b.node.dataset.phase])
      fit()
    },
    remove() {
      observer.disconnect()
      entries = []
      directory = null
      if (panel.matches(':popover-open')) panel.hidePopover()
      dock.remove()
    },
  }
}
