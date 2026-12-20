import { teamStrip } from './team-strip.js'
import { t } from './locale.js'
import { badge } from './status.js'
import { directory, memberStyle } from './team.js'
import { face, memberFace } from './motion.js'

// DSH publishes a running interval or a final result. Compare both clocks
// before interpreting the state so an old interval cannot keep a seat alive.
function latestTiming(a, b) {
  const time = t => t?.lastTurnEndedAt ?? t?.active?.through ?? t?.active?.since ?? -1
  const delta = time(a) - time(b)
  if (delta !== 0) return delta > 0 ? a : b
  if (a?.lastTurnCompleted != null) return a
  if (b?.lastTurnCompleted != null) return b
  return a?.active ? a : b
}

// Only direct children belong to this conversation. DSH can expose their
// lifecycle without exposing the contents or tools of their private turns.
export function participants(parent, projections, summaries, statuses) {
  const entries = projections?.[parent]?.values?.subagentCatalog || []
  const result = new Map()
  if (!Array.isArray(entries)) return result
  for (const entry of entries) {
    const { id, mode } = entry || {}
    if (typeof id !== 'string' || !id.trim() || id === parent || mode === 'external') continue
    const live = statuses?.get(id)
    const summary = summaries?.[id]
    const detail = projections?.[id]?.values?.subagentTiming
    const listed = summary?.projectionValues?.subagentTiming
    // An unopened child's summary can be fresher than its cached projection.
    const timing = latestTiming(detail, listed)
    const running = live?.running ?? summary?.running ?? !!timing?.active
    const phase = live?.pendingInteraction ? 'waiting' : running ? 'working'
      : live?.completionFailed ? 'error'
      : timing?.lastTurnCompleted === true ? 'completed' : 'idle'
    result.set(id, { phase, endedAt: timing?.lastTurnEndedAt })
  }
  return result
}

function seat(id) {
  const node = document.createElement('div')
  const icon = id ? memberFace(id) : face('assistant')
  const show = badge(node, icon)
  const label = document.createElement('bdi')
  const name = document.createElement('span')
  const suffix = document.createTextNode('')
  label.append(name, suffix)
  node.insertBefore(label, node.lastChild)
  return {
    id, node, icon,
    identify(value, code) {
      if (name.textContent !== value) name.textContent = value
      const text = code ? ' · ' + code : ''
      if (suffix.data !== text) suffix.data = text
      this.name = value
      this.code = code
    },
    show(phase) {
      if (node.dataset.phase !== phase) show(phase)
    },
  }
}

export function liveBar(root, actions, header) {
  const bar = document.createElement('div')
  bar.className = 'av-live'
  bar.setAttribute('role', 'group')
  bar.setAttribute('aria-label', t('团队动态'))
  const main = seat()
  bar.append(main.node)
  const team = document.createElement('div')
  team.className = 'av-team'
  bar.append(team)
  const strip = teamStrip(bar, team, seat, actions.stop)
  const cards = new Map()
  const finished = new Map()
  let phase = 'idle', current = new Map(), enabled = false, timer
  let pair, styles, names, writingUntil = 0, fold, end
  // Only confirmed finishes initiate a flight. Resolve the visible seats after layout.
  const pending = new Set()
  let delivery
  function remember(id, endedAt) {
    if (Number.isFinite(endedAt) && endedAt > (finished.get(id) ?? -1)) finished.set(id, endedAt)
  }
  function deliver() {
    delivery = null
    if (!enabled || document.hidden || !bar.isConnected || !pending.size) return pending.clear()
    const [origin, ...peers] = new Set(Array.from(pending, strip.speaker))
    if (actions.handoff(origin, peers, true)) {
      // A new job may start before the debounce ends. Only consume a finish
      // after playback starts, never when merely queued or blocked.
      for (const {id, endedAt} of pending) remember(id, endedAt)
      return pending.clear()
    }
    // A menu, a held pat or a transient layout can block this frame.
    for (const card of pending) if (performance.now() >= card.deadline) pending.delete(card)
    if (pending.size) delivery = setTimeout(deliver, 120)
  }
  function cancelDelivery(card) {
    pending.delete(card)
    if (!pending.size) {
      clearTimeout(delivery)
      delivery = null
    }
  }
  function remove(id, card) {
    cancelDelivery(card)
    clearTimeout(card.timer)
    card.node.remove()
    cards.delete(id)
  }
  function hide() {
    header?.removeAttribute('data-av-compact')
    strip.remove()
  }
  function render() {
    if (!enabled) return
    if (phase === 'idle' && !cards.size && !current.size) return hide()
    const target = root.querySelector('[data-composer-seat]')
    if (!target || target.closest('[data-conversation-session]') !== root) return hide()
    for (const [id, card] of cards) {
      const state = current.get(id)
      const next = state?.phase
      if (next === 'working' || next === 'waiting') {
        clearTimeout(card.timer)
        if (card.exit) cancelDelivery(card)
        card.exit = null
        continue
      }
      // Status updates can briefly show "running" before replaying an old
      // summary. The child's end timestamp identifies the actual DSH turn.
      const stale = Number.isFinite(state?.endedAt) && state.endedAt <= (finished.get(id) ?? -1)
      const exit = next === 'error' || (next === 'completed' && !stale) ? next : 'settling'
      if (card.exit === exit || (card.exit && exit === 'settling')) continue
      clearTimeout(card.timer)
      cancelDelivery(card)
      card.exit = exit
      card.timer = setTimeout(() => { remove(id, card); render() }, 3500)
      if (exit === 'completed' && pair.autoRelay !== false && pair.interact !== false && !document.hidden) {
        card.endedAt = state.endedAt
        card.deadline = performance.now() + 1600
        pending.add(card)
      }
    }
    for (const [id, {phase:next, endedAt}] of current) {
      if (cards.has(id)) continue
      if (next === 'working' || next === 'waiting') {
        const card = seat(id)
        cards.set(id, card)
        team.append(card.node)
      } else remember(id, endedAt) // Already closed before we saw the member work.
    }
    const labels = new Set()
    const duplicates = new Set()
    for (const id of cards.keys()) {
      const name = names.name(id)
      if (labels.has(name)) duplicates.add(name)
      labels.add(name)
    }
    for (const [id, card] of cards) {
      const title = names.label(id)
      const name = names.name(id)
      card.identify(name, duplicates.has(name) ? names.code(id) : null)
      if (card.styles !== styles) {
        card.icon.firstChild.style.background = memberStyle(pair, styles, id)
        card.styles = styles
      }
      card.show(card.exit || current.get(id).phase)
      const hint = title + ' · ' + card.node.querySelector('.av-caption').textContent.trim()
      if (card.icon.title !== hint) {
        card.icon.title = hint
        card.icon.setAttribute('aria-label', t('头像操作') + ' · ' + hint)
      }
    }
    if (phase === 'idle' && !cards.size) return hide()
    if (cards.size) bar.classList.remove('av-fold')
    main.show(phase === 'idle' ? 'team' : phase)
    strip.update(target, cards, names)
    header?.toggleAttribute('data-av-compact', true)
    if (pending.size && !delivery) delivery = setTimeout(deliver, 100)
  }
  return {
    configure(space, next, images) {
      pair = next
      styles = images
      names = directory(space, pair)
      enabled = pair.status !== false && pair.liveBar !== false
      if (pair.autoRelay === false || pair.interact === false) cards.forEach(cancelDelivery)
      if (enabled) render()
      else {
        cards.forEach((card, id) => remove(id, card))
        hide()
      }
    },
    update(space, projections, summaries, statuses) {
      current = participants(root.dataset.conversationSession, projections, summaries, statuses)
      names = directory(space, pair || {})
      render()
    },
    show(name, transient, deferred = false) {
      clearTimeout(timer)
      clearTimeout(fold)
      clearTimeout(end)
      bar.classList.remove('av-fold')
      if (name === 'writing' && phase !== 'writing') writingUntil = performance.now() + 480
      const remaining = writingUntil - performance.now()
      const delay = cards.size ? 1400 : 0
      if (!deferred && transient && name === 'completed' && !root.hasAttribute('data-av-child')) {
        const pause = phase === 'writing' ? Math.max(0, remaining) : 0
        actions.complete(enabled ? pause + delay : 0)
      }
      if (phase === 'writing' && remaining > 0 && ['idle','completed','working'].includes(name)) {
        timer = setTimeout(() => this.show(name, transient, true), Math.ceil(remaining))
        return
      }
      phase = ['unknown', 'cancelled', 'aborted'].includes(name) ? 'idle' : name
      render()
      if (!transient) return
      if (name === 'completed' && enabled) {
        // Let the last relay land before stamping the answer.
        end = setTimeout(() => {
          if (enabled && !root.hasAttribute('data-av-child')) actions.celebrate(main.icon)
        }, delay)
        fold = setTimeout(() => {
          if (!cards.size && pair.interact !== false) bar.classList.add('av-fold')
        }, delay + 1370)
        timer = setTimeout(() => { phase = 'idle'; bar.classList.remove('av-fold'); render() }, delay + 1670)
      } else timer = setTimeout(() => { phase = 'idle'; render() }, 2000)
    },
    clear() {
      enabled = false
      finished.clear()
      clearTimeout(end)
      clearTimeout(fold)
      clearTimeout(timer)
      bar.classList.remove('av-fold')
      phase = 'idle'
      cards.forEach((card, id) => remove(id, card))
      hide()
    },
  }
}
