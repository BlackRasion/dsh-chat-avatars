// One visual response per sender, even if several reports share an avatar.
// IDs stay out of the DOM. Short codes and artwork are not identities.
export const senders = new WeakMap()

export function visible(el) {
  if (!el?.isConnected) return false
  const r = el.getBoundingClientRect()
  if (!r.width || r.top < 0 || r.bottom > innerHeight) return false
  const hit = el.getRootNode().elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
  return !!hit && el.contains(hit)
}

function teammates(root, origin, wave) {
  const seen = new Set([senders.get(origin)])
  const peers = []
  const scope = origin.closest('.av-live') || root
  for (const el of scope.querySelectorAll('.av-face[data-who=agent]')) {
    const id = senders.get(el)
    if (seen.has(id) || !visible(el)) continue
    seen.add(id)
    peers.push(el)
    if (!wave && peers.length === 3) break
  }
  const more = wave && origin.closest('.av-live')?.querySelector('.av-more')
  if (more && !origin.closest('.av-roster') && visible(more)) peers.push(more)
  return peers
}

const ease = 'cubic-bezier(.22,.72,.24,1)'
const pose = (offset, transform = 'none', opacity = 1) => ({ offset, transform, opacity, easing: ease })

const glide = (offset, scale, opacity = 1) => ({
  offset, offsetDistance: offset * 100 + '%', transform: `scale(${scale})`, opacity,
})

// Take off steeply, clear the entire row, then bank down towards the lead.
// The manual popover escapes the composer's clip without taking focus.
function flyOver(plane, origin, receiver) {
  const a = origin.getBoundingClientRect(), b = receiver.getBoundingClientRect()
  const x = a.left + a.width/2, y = a.top + a.height/2
  const tx = b.left + b.width/2, ty = b.top + b.height/2
  const dx = tx - x
  const top = origin.closest('.av-live').getBoundingClientRect().top
  const peak = Math.max(17,top - Math.min(78, 27 + Math.abs(dx)*.1))
  const path = `M ${x} ${y} C ${x} ${peak+6} ${x+dx*.14} ${peak} ${x+dx*.5} ${peak} S ${tx} ${peak+6} ${tx} ${ty}`
  plane.classList.add('av-flight')
  plane.popover = 'manual'
  plane.style.offsetPath = 'path("' + path + '")'
  plane.showPopover()
}

// 'follow' starts at release. The origin is already bouncing from pat().
export function ensemble(root, origin, kind, receiver, signal, quiet, peers = []) {
  const animations = []
  const marks = []
  signal.addEventListener('abort', () => {
    for (const animation of animations) animation.cancel()
    for (const mark of marks) mark.remove()
  }, { once: true })
  function animate(el, frames, duration, delay) {
    animations.push(el.animate(frames, { duration, delay, fill: 'both' }))
  }
  function react(button, delay, sign, symbol, fly) {
    const image = button.querySelector('.av-image') || button
    if (quiet) {
      animate(image, [{ outline: '2px solid #4d6bfe' }, { outline: '2px solid #4d6bfe' }], 380, 0)
      return
    }
    const mark = document.createElement('span')
    mark.className = 'av-cue'
    mark.setAttribute('aria-hidden', 'true')
    mark.innerHTML = '<svg viewBox="0 0 24 20">' + symbol + '</svg>'
    button.append(mark)
    marks.push(mark)
    animate(image, [
      pose(0), pose(.18,'translateY(4%) scale(1.1,.86)'),
      pose(.44,`translate(${sign * 8}%,-19%) rotate(${sign * 13}deg) scale(.95,1.08)`),
      pose(.69,'scale(1.05,.94)'), pose(.86,`rotate(${-sign * 4}deg)`), pose(1),
    ], 520, delay)
    if (fly) return mark
    animate(mark, [
      pose(0,'translateY(30%) scale(.25)',0), pose(.29,'translateY(-8%) scale(1.12)'),
      pose(.57,'scale(.94)'), pose(1,'translateY(-48%) scale(.64)',0),
    ], 455, delay + 90)
  }
  const spark = '<path fill="#ffd060" d="M10 1 13 8 20 11 13 13 10 19 7 13 1 11 7 8Z"/><path d="M20 1v6m-3-3h6"/>'
  const pop = '<path fill="#ff9674" d="m3 5 5-2 2 13-3 1Zm10 10 3-13 5 2-6 12Z"/>'
  if (kind === 'ack') {
    [origin,...peers].forEach((el,i) => react(el, i * 40, -1, spark))
  } else if (kind === 'relay') {
    const target = visible(receiver)
    const fly = target && origin.closest('.av-team,.av-more') && receiver.closest('.av-live')
    const plane = react(origin, 0, 1, '<path fill="#a4bcff" d="M1 9 22 1 16 19 10 13Zm9 4L22 1"/>', fly)
    peers.filter(visible).forEach((peer, i) => react(peer, i * 55, -1, spark))
    if (target) {
      if (plane) {
        flyOver(plane, origin, receiver)
        animate(plane, [
          glide(0,.32,0), glide(.14,1), glide(.55,1.08), glide(.9,.94), glide(1,.3,0),
        ], 780, 45)
      }
      react(receiver, plane ? 670 : 320, -1, spark)
    }
  } else {
    if (kind === 'wave') react(origin, 0, 1, pop)
    const responders = teammates(root, origin, kind === 'wave')
    // Reserve 184 ms for the lead and 545 ms for the last cue.
    const interval = Math.min(166, (1500 - 184 - 545) / Math.max(1, responders.length - 1))
    responders.forEach((peer, i) => {
      react(peer, 184 + i * interval, i % 2 ? 1 : -1, i % 2 ? pop : spark)
    })
  }
  return Promise.allSettled(animations.map(a => a.finished))
}
