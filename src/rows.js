import { t } from './locale.js'
import { directory, memberStyle } from './team.js'
import { face, memberFace } from './motion.js'
import { reports } from './identity.js'
import { sender } from './contract.js'

const session = '[data-conversation-session]'
const row = '[data-chat-node-key]'
const attributes = ['data-chat-node-key', 'data-chat-flow-kind', 'data-chat-group-part', 'data-chat-turn', 'data-turn-process-hidden', 'hidden']

// Only add/remove our own controls. Never wrap or move host content.
export function attach(root, nodes, interactive) {
  let pair = {}, styles = {}, members = directory(null, pair)
  // Relays can arrive before the catalog, or outlive it in inherited history.
  // Retain IDs only for this mount, so scrolling away cannot renumber a tie.
  const senders = new Set()
  const backgrounds = new Map()
  function decorate({ button, id }) {
    if (!id || !button) return
    if (!backgrounds.has(id)) backgrounds.set(id, memberStyle(pair, styles, id))
    button.firstElementChild.style.background = backgrounds.get(id)
    members.decorate(button,id)
    button.title = members.label(id)
    button.setAttribute('aria-label', t('头像操作') + ' · ' + button.title)
  }
  const rows = new Map()
  // One portrait per mounted turn. Process folding can change the first
  // visible answer without changing a single chat node.
  const turns = new Map()
  // A live turn may spend minutes on tools before its first text block.
  // Keep the interactive portrait next to its own prompt until that reply
  // takes over. Do not assign a sender to context, reasoning or tool rows.
  const working = document.createElement('div')
  working.className = 'av-working'
  working.append(face('assistant'))
  let activeTurn, workPending = false
  function syncWork() {
    workPending = false
    if (!activeTurn) return working.remove()
    const replies = turns.get(activeTurn)
    if (replies) {
      for (const el of replies) {
        if (el.dataset.avRole === 'assistant') return working.remove()
      }
    }
    const selector = '[data-chat-turn="' + CSS.escape(activeTurn) + '"][data-av-role="user"]:not([hidden]):not([data-turn-process-hidden])'
    const prompt = Array.from(root.querySelectorAll(selector)).find(el => el.closest(session) === root)
    if (!prompt) working.remove()
    else if (working.parentNode !== prompt) prompt.append(working)
  }
  function scheduleWork(binding) {
    if (!activeTurn || binding.turn !== activeTurn || workPending) return
    workPending = true
    queueMicrotask(syncWork)
  }
  function group(element, turn) {
    const previous = element.dataset.avRole === 'assistant' || element.dataset.avRole === 'continuation'
    if (!turn && !previous) return
    const key = rows.get(element)?.turn
    if (!key) return
    const items = turns.get(key) || new Set()
    if (turn) items.add(element)
    else items.delete(element)
    if (items.size) turns.set(key, items)
    else turns.delete(key)
    let first
    for (const el of items) {
      if (el.hidden || el.hasAttribute('data-turn-process-hidden')) continue
      if (!first || el.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING) first = el
    }
    for (const el of items) {
      const binding = rows.get(el)
      el.dataset.avRole = el === first ? 'assistant' : 'continuation'
      if (el !== first) {
        binding.button?.remove()
        binding.button = null
      } else if (binding.unsubscribe && !binding.button) {
        binding.button = face('assistant')
        el.append(binding.button)
      }
    }
  }
  // Reserve the gutter from the snapshot. Only mount interactive controls near
  // the viewport, so scrolling never changes line wrapping for stable messages.
  const pending = new Set()
  let frame
  function reserve() {
    frame = null
    let remaining = 240
    for (const binding of pending) {
      pending.delete(binding)
      binding.paint()
      if (!--remaining) break
    }
    if (pending.size) frame = requestAnimationFrame(reserve)
  }
  const nearby = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      const binding = rows.get(target)
      if (!binding) continue
      if (isIntersecting) {
        pending.delete(binding)
        binding.start()
      } else pause(binding)
    }
  }, { rootMargin: '1200px 0px', scrollMargin: '1200px 0px' })
  function pause(binding) {
    binding.button?.remove()
    binding.button = null
    try { binding.unsubscribe?.() } catch { /* Already released by host. */ }
    binding.unsubscribe = null
  }
  function drop(element) {
    const binding = rows.get(element)
    if (!binding) return
    scheduleWork(binding)
    pending.delete(binding)
    nearby.unobserve(element)
    pause(binding)
    group(element, false)
    rows.delete(element)
    reports.delete(element)
    element.classList.remove('av-related')
    element.removeAttribute('data-av-role')
  }
  function bind(element) {
    if (element.closest(session) !== root) return
    drop(element)
    const { chatNodeKey: key, chatFlowKind: kind, chatGroupPart: part } = element.dataset
    if (!key || !kind || !root.contains(element)) return
    if (kind === 'assistant-step' && part === 'reasoning') return
    const source = nodes.source(key)
    const binding = { turn: element.dataset.chatTurn }
    function paint() {
      let role, id
      try {
        const identity = sender(source.getSnapshot(), kind, part)
        role = identity?.role
        id = identity?.id
      } catch {
        // A host schema mismatch must never interrupt another subscriber.
        role = null
      }
      if (binding.id !== id) {
        element.classList.remove('av-related')
        if (id) reports.set(element,id)
        else reports.delete(element)
      }
      if (element.dataset.avRole !== role && (role === 'user' || role === 'assistant' || element.dataset.avRole)) {
        scheduleWork(binding)
      }
      if (role === 'assistant' && binding.turn) {
        if (element.dataset.avRole === 'continuation') return
        if (element.dataset.avRole === 'assistant' && binding.button?.parentNode === element) return
        if (element.dataset.avRole !== 'assistant') {
          binding.button?.remove()
          binding.button = null
          binding.id = null
        }
        return group(element, true)
      }
      group(element, false)
      if (element.dataset.avRole === role && binding.id === id && binding.button?.parentNode === element) return
      binding.button?.remove()
      binding.button = null
      binding.id = id
      if (!role) return element.removeAttribute('data-av-role')
      element.dataset.avRole = role
      if (!binding.unsubscribe) return
      if (role !== 'agent') {
        binding.button = face(role)
      } else if (id) {
        senders.add(id)
        if (members.register(id)) rows.forEach(decorate)
        const button = binding.button = memberFace(id)
        button.classList.add('av-member')
        button.disabled = !interactive
        decorate(binding)
      }
      if (binding.button) element.append(binding.button)
    }
    binding.start = () => {
      if (binding.unsubscribe) return
      binding.unsubscribe = source.subscribe(paint)
      paint()
    }
    rows.set(element, binding)
    if (rows.size <= 32) binding.start()
    else {
      binding.paint = paint
      pending.add(binding)
      if (frame == null) frame = requestAnimationFrame(reserve)
      nearby.observe(element)
    }
  }
  function visit(tree, fn) {
    if (tree.nodeType !== 1) return
    if (tree.matches(row)) fn(tree)
    tree.querySelectorAll(row).forEach(fn)
  }
  function update(records) {
    const changed = new Set()
    for (const record of records) {
      if (record.type === 'attributes' && (rows.has(record.target) || record.target.matches(row))) changed.add(record.target)
      for (const tree of record.removedNodes) visit(tree, el => changed.add(el))
      for (const tree of record.addedNodes) visit(tree, el => changed.add(el))
    }
    for (const el of changed) {
      drop(el)
      if (root.contains(el) && el.matches(row)) bind(el)
    }
  }
  const observer = new MutationObserver(records => {
    try { update(records) } catch {
      dispose()
      console.warn('[Avatar Studio] Chat node contract changed')
    }
  })
  function dispose() {
    activeTurn = undefined
    working.remove()
    observer.disconnect()
    nearby.disconnect()
    cancelAnimationFrame(frame)
    rows.forEach((_, el) => drop(el))
  }
  try {
    root.querySelectorAll(row).forEach(bind)
    observer.observe(root, { subtree: true, childList: true, attributeFilter: attributes })
    return {
      dispose, senders,
      work(turn) {
        activeTurn = Number.isSafeInteger(turn) ? String(turn) : undefined
        syncWork()
      },
      update(nextSpace, nextPair = pair, nextStyles = styles) {
        members = directory({ ...nextSpace, senders }, nextPair)
        if (styles !== nextStyles) backgrounds.clear()
        pair = nextPair
        styles = nextStyles
        rows.forEach(decorate)
      },
    }
  } catch (error) {
    dispose()
    throw error
  }
}
