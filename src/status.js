import { t } from './locale.js'
// Each state has a distinct silhouette. Colour and motion are supplementary.
export const states = {
  thinking: ['思考中', 'M12 2Q13 11 22 12Q13 13 12 22Q11 13 2 12Q11 11 12 2Z'],
  search: ['搜索中', 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6'],
  execute: ['执行中', 'M4 6l6 6-6 6m9 0h7'],
  writing: ['回复中', 'M4 20l5-1L21 7l-4-4L5 15Zm10-14 4 4'],
  waiting: ['等你确认', 'M8 5v14M16 5v14'],
  completed: ['已完成', 'M4 12l5 5L20 6'],
  error: ['出错了', 'M12 3 2 20h20ZM12 9v4m0 3v.3'],
}

export function badge(element, button) {
  element.classList.add('av-badge')
  element.innerHTML = `<span class="av-portrait"></span><span class="av-caption" role="status">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path/></svg><span></span></span>`
  const portrait = element.querySelector('.av-portrait')
  if (button) portrait.append(button)
  // Keep the ring in the same transform as the image, never the hit area.
  const ring = button?.firstElementChild || portrait
  ring.classList.add('av-ring')
  const path = element.querySelector('path')
  const label = element.querySelector('.av-caption span')
  let timer
  function show(name, transient = false) {
    clearTimeout(timer)
    const state = name === 'working' ? ['工作中', states.execute[1]]
      : name === 'settling' ? ['收尾中', states.waiting[1]]
      : name === 'team' ? ['协作中', states.thinking[1]] : states[name]
    element.dataset.phase = state ? name : 'idle'
    path.setAttribute('d', state?.[1] || '')
    label.textContent = t(state?.[0] || '')
    if (transient && name === 'completed') timer = setTimeout(() => show('idle'), 1600)
  }
  show('idle')
  return show
}

// Only acknowledge an end event for a turn observed live in this view.
export function track(show, hasReply = () => false) {
  let live, previous, written, resumedAt, enabled = false
  return {
    // A frozen tab can receive a backlog on resume. Ordinary hidden tabs
    // stay live and still notify immediately.
    resume(time) {
      if (live != null) resumedAt = time
    },
    update(phase, turn, outcome, running, endedAt) {
      const next = [phase, turn, outcome, running, endedAt]
      if (previous && next.every((value, i) => value === previous[i])) return
      previous = next
      if (!enabled) return
      if (turn !== live) live = resumedAt = undefined
      if (phase === 'writing') written = turn
      if (running && turn != null && !outcome) live = turn
      // The timeline can close before the session status catches up.
      if (outcome && turn != null && live === turn) {
        if (running) return
        const stale = outcome === 'completed' && Number.isFinite(endedAt) && endedAt < resumedAt
        live = resumedAt = undefined
        if (stale) return show('idle')
        // A fast final text block can be committed between UI publications.
        if (outcome === 'completed' && written !== turn && hasReply(turn)) show('writing')
        show(outcome, true)
      } else show(phase)
    },
    enable(on) {
      if (enabled === on) return
      enabled = on
      live = written = resumedAt = undefined
      show('idle')
      if (on && previous) {
        const last = previous
        previous = undefined
        this.update(...last)
      }
    },
  }
}
