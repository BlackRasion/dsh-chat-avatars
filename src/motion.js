import { linkReports } from './identity.js'
import { dragFive, highFive } from './five.js'
import { seal } from './seal.js'
import { instrument, soundEnabled } from './sound.js'
import { duet, jump } from './rhythm.js'
import { memberKey } from './art.js'
import { t } from './locale.js'
import { ensemble, senders, visible } from './ensemble.js'
import { pat } from './pat.js'
import { optionsPanel } from './options.js'

const relayInterval = 4000
export const directPat = settings => settings.pat !== false

export function face(role) {
  const el = document.createElement('button')
  el.className = 'av-face'
  el.type = 'button'
  el.innerHTML = '<span class="av-image" aria-hidden="true"></span>'
  el.dataset.who = role
  el.setAttribute('aria-label', t(role === 'user' ? '我的头像操作' : 'AI 头像操作'))
  return el
}

export function memberFace(id) {
  const button = face('agent')
  senders.set(button, id)
  return button
}

// Contact happens outside the message column. Never fly across the text.
function room(el, root) {
  const r = el.getBoundingClientRect()
  const bounds = root.getBoundingClientRect()
  if (el.closest('#from-me')) return bounds.width >= r.width * 2.5
  const edge = r.right + r.width * 1.22
  if (edge > Math.min(innerWidth, bounds.right)) return false
  for (const y of [.1, .5, .9]) {
    const hit = el.getRootNode().elementFromPoint(edge - 5, r.top + r.height * y)
    if (!hit || !root.contains(hit) || hit.closest('button,a,input,[contenteditable]')) return false
  }
  return true
}

export function interactions(root, edit, receiver, sound = instrument()) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const scope = new AbortController()
  const options = { signal: scope.signal }
  const clearLinks = root.hasAttribute('data-conversation-session') && linkReports(root,scope.signal)
  let enabled = true
  let active, menu, press, cancelDrag, dragged
  let direct = false, autoRelay = false, reportFallback = false
  let latestTurn, pendingFrame, lastRelay = -Infinity, automatic
  // Confirmed finishes share an active flight. The sound cooldown never
  // suppresses a later visual handoff.
  const replies = new Set()
  const destination = () => root.querySelector('.av-live > .av-badge .av-face') || receiver
  function handoff(origin, peers = [], completed = false) {
    if (!autoRelay || !enabled || menu || cancelDrag || reduced.matches || document.hidden ||
        (active && (!automatic || playing !== 'handoff')) || !visible(destination())) return false
    const ready = [origin, ...peers].filter(visible)
    if (!ready.length) return false
    const now = performance.now()
    if (!active && (completed || now - lastRelay >= relayInterval)) {
      play('relay', ready[0], false, ready.slice(1))
    } else {
      const fresh = ready.filter(el => el.closest('.av-live') && !el.querySelector('.av-cue'))
      if (!fresh.length) return completed && !!automatic
      const reply = new AbortController()
      replies.add(reply)
      ensemble(root, fresh[0], 'ack', null, reply.signal, false, fresh.slice(1)).then(() => {
        replies.delete(reply)
        reply.abort()
      })
    }
    return true
  }
  // Blur and scrolling cancel the animation, never a confirmed notification.
  function complete(delay) {
    if (!audio.gesture) return
    const offset = document.hidden ? 0 : delay + (reduced.matches ? 0 : 320)
    sound.complete(scope.signal, offset, root.dataset.conversationSession, latestTurn)
  }
  function celebrate(origin) {
    if (!enabled || active || menu || cancelDrag || document.hidden || !visible(origin)) return
    const action = active = automatic = new AbortController()
    finish(action, seal(origin, action.signal, reduced.matches))
  }
  // Virtual scrolling remounts history. Only newly observed turns qualify.
  let busy = false
  function observeTurn(turn, running) {
    if (busy !== !!running) {
      busy = !!running
      sound.hold(busy && audio.gesture && !root.hasAttribute('data-av-child'))
    }
    if (!running) cancelAnimationFrame(pendingFrame)
    if (!Number.isSafeInteger(turn) || turn === latestTurn) return
    cancelAnimationFrame(pendingFrame)
    const fresh = latestTurn != null && turn > latestTurn
    latestTurn = Math.max(latestTurn ?? turn, turn)
    if (!reportFallback || !fresh || !running || !enabled || active || menu || cancelDrag || reduced.matches) return
    pendingFrame = requestAnimationFrame(() => {
      const rows = root.querySelectorAll('[data-chat-turn="' + turn + '"] > .av-member')
      const origin = Array.from(rows).find(el => senders.has(el) && visible(el))
      if (origin) handoff(origin)
    })
  }
  function stop() {
    cancelDrag?.()
    cancelDrag = null
    cancelAnimationFrame(pendingFrame)
    menu?.remove()
    menu = null
    const pointer = press
    press = null
    if (pointer?.id != null && pointer.origin.hasPointerCapture(pointer.id)) {
      pointer.origin.releasePointerCapture(pointer.id)
    }
    for (const reply of replies) reply.abort()
    replies.clear()
    active?.abort()
    active = automatic = null
  }
  const scroll = { ...options, capture: true, passive: true }
  // DSH scrolls the transcript as it streams. The dock itself stays put.
  function onScroll() {
    if (!automatic && !replies.size) stop()
  }
  document.addEventListener('scroll', onScroll, scroll)
  window.addEventListener('scroll', onScroll, options)
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && (active || cancelDrag || replies.size)) stop()
  }, options)
  window.addEventListener('blur', stop, options)
  window.addEventListener('resize', stop, options)
  document.addEventListener('visibilitychange', stop, options)
  reduced.addEventListener('change', stop, options)

  function finish(action, promise) {
    promise.then(() => {
      if (action === automatic) {
        action.abort()
        active = automatic = null
      } else if (active === action) stop()
    })
  }

  function partner(origin) {
    if (senders.has(origin) || !visible(origin)) return
    const who = origin.dataset.who
    const other = who === 'user' ? 'assistant' : 'user'
    const turn = origin.closest('[data-chat-turn]')?.dataset.chatTurn
    if (!turn && root.hasAttribute('data-conversation-session')) return
    const exchange = turn ? '[data-chat-turn="' + CSS.escape(turn) + '"] > ' : ''
    const selector = '.av-face[data-who=' + other + ']'
    return Array.from(root.querySelectorAll(exchange + selector +
      (turn && other === 'assistant' ? ', ' + exchange + '.av-working ' + selector : ''))).find(visible)
  }

  let pairPat = true
  let audio = {}, playing
  function voice(action, group) {
    playing = group
    return (...args) => {
      if (audio[group]) sound.note(action.signal, ...args)
    }
  }
  function play(kind, origin, manual = true, peers = [], drag) {
    stop()
    if (!enabled || !origin?.isConnected) return
    if (kind === 'pat') {
      begin(origin, null)
      const timer = setTimeout(() => release(null, false), 160)
      active.signal.addEventListener('abort', () => clearTimeout(timer), { once: true })
      return
    }
    const action = active = new AbortController()
    if (!manual && origin.closest('.av-live')) automatic = action
    const note = voice(action, manual ? 'gesture' : 'handoff')
    if (senders.has(origin) || kind === 'wave' || kind === 'relay') {
      if (manual) note(kind)
      else if (performance.now() - lastRelay >= relayInterval) {
        lastRelay = performance.now()
        if (document.hasFocus()) note(kind)
      }
      finish(action, ensemble(root, origin, kind, destination(), action.signal, reduced.matches, peers))
      return
    }
    const animations = []
    const who = origin.dataset.who
    const peer = kind === 'tap' ? null : partner(origin)
    const user = who === 'user' ? origin : peer
    const ai = who === 'assistant' ? origin : peer
    let guest, spark
    action.signal.onabort = () => {
      for (const animation of animations) animation.cancel()
      guest?.remove()
      spark?.remove()
    }
    function animate(el, frames, duration, delay = 0, fill = 'both') {
      animations.push(el.animate(frames, { duration, delay, fill }))
    }
    function pose(offset, transform = 'none', opacity = 1) {
      return { offset, transform, opacity, easing: 'cubic-bezier(.28,.08,.16,1)' }
    }
    function nod(el, sign, delay) {
      const mark = document.createElement('span')
      mark.className = 'av-comic'
      mark.setAttribute('aria-hidden', 'true')
      mark.innerHTML = delay
        ? '<svg viewBox="0 0 36 28"><path fill="#ffbd49" d="M15 1l6 8 12-4-6 10 7 6-12-1-6 7-2-10-11-3 10-4Z"/></svg>'
        : '<svg viewBox="0 0 36 28"><path fill="#ff8265" d="M7 23 1 9l7-2 3 15Zm8-3L14 2l8 1-3 17Zm8 2L29 7l6 5-9 12Z"/></svg>'
      el.append(mark)
      action.signal.addEventListener('abort', () => mark.remove(), { once: true })
      animate(mark, [
        pose(0, 'scale(.2)', 0), pose(.23, 'scale(1.13) rotate(8deg)'),
        pose(.52, 'scale(.97) rotate(-6deg)'), pose(1, 'translateY(-15%) scale(.6)', 0),
      ], 470, delay + 114)
      animate(el, [
        pose(0), pose(.2, 'translateY(5%) scale(1.07,.9)'),
        pose(.46, `translate(${sign * 10}%,-18%) rotate(${sign * 15}deg) scale(.96,1.05)`),
        pose(.73, 'translateY(2%) scale(1.03,.97)'), pose(1),
      ], 540, delay)
    }
    if (reduced.matches) {
      if (kind === 'five' && peer) note('five', 0, .75 * .25)
      else note('tap')
      for (const el of [origin, peer].filter(Boolean)) {
        animate(el, [{ boxShadow: '0 0 0 3px #4d6bfe' }], 460)
      }
    } else if (kind === 'five' && peer) {
      highFive(user, ai, animate, action.signal, note, drag)
    } else if (kind === 'duet') {
      duet(origin, peer, animate, action.signal, note)
    } else if (kind === 'tap') {
      animate(origin.querySelector('.av-image'), jump(who === 'user' ? -1 : 1, .76), 480)
      note('tap', 90)
    } else if (kind === 'visit' && peer && visible(origin) && room(user, root)) {
      note('visit')
      guest = document.createElement('span')
      guest.className = 'av-guest'
      guest.setAttribute('aria-hidden', 'true')
      spark = document.createElement('span')
      spark.className = 'av-spark'
      spark.setAttribute('aria-hidden', 'true')
      user.append(guest, spark)
      // Make space for the visitor only for the duration of this preview.
      if (user.closest('#from-me')) animate(user, [
        {translate:'0'}, {translate:'-120%',offset:.2}, {translate:'-120%',offset:.74}, {translate:'0'},
      ],1380)
      animate(spark, [
        pose(0, 'scale(.1) rotate(-24deg)', 0), pose(.31, 'translateY(-18%) scale(1.15)'),
        pose(1, 'translateY(-58%) scale(.18) rotate(30deg)', 0),
      ], 360, 506)
      animate(ai, [
        pose(0), pose(.11, 'translateY(7%) scale(1.12,.82)'),
        pose(.21, 'translateY(-13%) scale(.3,1.12)', 0),
        pose(.73, 'translateY(-10%) scale(.4,.8)', 0),
        pose(.85, 'translateY(4%) scale(1.09,.91)'), pose(1),
      ], 1380)
      animate(guest, [
        pose(0, 'translate(116%,-21%) scale(.1)', 0),
        pose(.19, 'translate(119%,-9%) scale(1.04) rotate(12deg)'),
        pose(.37, 'translate(88%,1%) scale(.9,1.03) rotate(-12deg)'),
        pose(.54, 'translate(102%,-6%) rotate(6deg)'),
        pose(.74, 'translate(94%,-2%) rotate(-7deg)'),
        pose(1, 'translate(108%,-21%) scale(.12)', 0),
      ], 810, 240)
      animate(user, [
        pose(0), pose(.27, 'rotate(6deg)'), pose(.47, 'translate(-9%,3%) rotate(-11deg) scale(.94,1.02)'),
        pose(.72, 'translate(1%,-3%) rotate(5deg)'), pose(1),
      ], 670, 292)
    } else {
      note('call', 110)
      if (peer) note('answer', 365)
      nod(origin, who === 'user' ? -1 : 1, 0)
      if (peer) nod(peer, who === 'user' ? 1 : -1, 255)
    }
    finish(action, Promise.allSettled(animations.map(a => a.finished)))
  }

  function open(origin) {
    stop()
    const member = senders.get(origin)
    const lead = !member && origin.closest('.av-live')
    const items = !enabled ? [] : lead
      ? [['拍拍头', 'pat'], ...(lead.querySelector('.av-team .av-face') ? [['接力', 'wave']] : [])]
      : member
      ? [['拍拍头', 'pat'], ['接力', 'wave'], ['交接', 'relay']]
      : [['轻碰', 'tap'], ['呼应', 'echo'], ['合拍', 'duet'], ...(partner(origin) ? [['击掌','five']] : []), ['贴贴', 'visit']]
    if (edit) items.push(['编辑头像', 'edit'])
    if (!items.length) return
    menu = optionsPanel(root, origin, items, kind => {
      stop()
      if (!origin.isConnected) return
      origin.focus({ preventScroll: true })
      if (kind === 'edit') edit(member ? memberKey(member) : origin.dataset.who)
      else play(kind, origin)
    }, panel => { if (menu === panel) stop() })
  }

  function target(e) {
    const origin = e.target.closest('.av-face')
    if (!origin || origin.disabled) return
    const session = origin.closest('[data-conversation-session]')
    if (!session || session === root) return origin
  }
  function begin(origin, id, defer = false) {
    stop()
    active = new AbortController()
    if (id != null) origin.setPointerCapture(id)
    const peer = direct && pairPat && !reduced.matches ? partner(origin) : null
    const action = active
    const start = () => pat(origin, action.signal, reduced.matches, peer, voice(action, 'pat'))
    if (!defer) press = { origin, id, release: start() }
    else {
      // Allow a short drag threshold before a stationary press becomes a pat.
      let lift
      const timer = setTimeout(() => { lift = start() }, 85)
      action.signal.addEventListener('abort', () => clearTimeout(timer), {once:true})
      press = { origin, id, release() {
        clearTimeout(timer)
        return (lift || start())()
      } }
    }
  }
  function release(id, follow = true) {
    if (!press || press.id !== id) return
    const held = press
    const action = active
    press = null
    if (!held.origin.isConnected) return stop()
    const responses = [held.release()]
    if (follow && senders.has(held.origin) && !reduced.matches) {
      responses.push(ensemble(root, held.origin, 'follow', receiver, action.signal, false))
    }
    finish(action, Promise.allSettled(responses))
  }
  root.addEventListener('pointerdown', e => {
    const origin = target(e)
    if (!origin || !enabled || e.button !== 0 || !e.isPrimary) return
    dragged = false
    const peer = origin.dataset.who === 'user' && !reduced.matches && partner(origin)
    if (direct) begin(origin, e.pointerId, !!peer)
    else if (peer) stop()
    if (!peer) return
    cancelDrag = dragFive(e, origin, peer, () => {
      dragged = true
      // Keep pointer capture when a held pat turns into a drag.
      press = null
      active?.abort()
      active = automatic = null
    }, pose => {
      if (partner(origin) === peer) play('five', origin, true, [], pose)
    }, () => { cancelDrag = null })
  }, options)
  // Chromium may fire contextmenu before pointerup. Its native light-dismiss
  // would close a newly opened popover during that same click.
  root.addEventListener('pointerup', e => {
    release(e.pointerId)
    const origin = target(e)
    if (direct && origin && e.button === 2 && e.pointerType !== 'touch') open(origin)
  }, options)
  for (const event of ['pointercancel', 'lostpointercapture']) {
    root.addEventListener(event, e => { if (press?.id === e.pointerId) stop() }, options)
  }
  root.addEventListener('keydown', e => {
    const origin = target(e)
    if (!origin || !direct || e.key !== ' ') return
    e.preventDefault()
    if (!e.repeat) begin(origin, null)
  }, options)
  root.addEventListener('keyup', e => {
    if (press && e.key === ' ') {
      e.preventDefault()
      release(null)
    }
  }, options)
  root.addEventListener('focusout', e => {
    if (press && press.id === null && press.origin === e.target) stop()
  }, options)
  root.addEventListener('contextmenu', e => {
    const origin = target(e)
    if (!origin || (!direct && !(cancelDrag && e.pointerType === 'touch'))) return
    e.preventDefault()
    if (!press && !menu && !e.pointerType) open(origin)
  }, options)
  root.addEventListener('click', e => {
    const origin = target(e)
    if (!origin) return
    e.stopPropagation()
    if (dragged && e.detail) return
    if (!direct || e.detail === 0) open(origin)
  }, options)
  return {
    play, stop, observeTurn, handoff, complete, celebrate,
    enable(settings) {
      const value = settings.interact !== false
      const patOnClick = directPat(settings)
      const audible = value && soundEnabled(settings)
      const previous = audio
      audio = {
        pat: audible && settings.patSound !== false,
        handoff: audible && settings.handoffSound === true && settings.autoRelay !== false,
        gesture: audible && settings.actionSound !== false,
      }
      if (!audible || (previous[playing] && !audio[playing]) || (previous.gesture && !audio.gesture)) sound.close()
      if (busy && previous.gesture !== audio.gesture) sound.hold(audio.gesture && !root.hasAttribute('data-av-child'))
      autoRelay = value && settings.autoRelay !== false
      // Only use a new turn's report when there is no live bar to own completion.
      reportFallback = autoRelay && (settings.liveBar === false || settings.status === false)
      if (!reportFallback) cancelAnimationFrame(pendingFrame)
      if ((automatic || replies.size) && (!autoRelay || settings.liveBar === false || settings.status === false)) stop()
      const paired = settings.pairPat !== false
      if (direct !== (value && patOnClick) || paired !== pairPat) stop()
      pairPat = paired
      enabled = value
      direct = value && patOnClick
      root.toggleAttribute('data-av-pat', direct)
      root.toggleAttribute('data-av-quiet', !enabled)
      if (!enabled) { stop(); if (clearLinks) clearLinks() }
    },
    dispose() {
      stop()
      sound.close()
      scope.abort()
      root.removeAttribute('data-av-pat')
      root.removeAttribute('data-av-quiet')
    },
  }
}
