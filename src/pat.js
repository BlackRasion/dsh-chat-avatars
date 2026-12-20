import { joinAfter, rebound, squeeze } from './rhythm.js'
// Animate only the portrait: the button and its hit area never move.
const hold = 950
const glide = 'cubic-bezier(.24,.72,.32,1)'
const frame = (offset, transform) => ({ offset, transform, easing: glide })

export function pat(button, signal, quiet, peer, note) {
  const portrait = button.querySelector('.av-image')
  const hand = document.createElement('span')
  hand.className = 'av-hand'
  hand.setAttribute('aria-hidden', 'true')
  // Look down onto the back of the hand. The fingertips hug the crown.
  hand.innerHTML = `<svg viewBox="0 0 56 44" stroke-linecap="round" stroke-linejoin="round">
    <path fill="#fff5e5" d="M22 7Q16 11 13 16L7 21C3 25 7 31 12 29L16 27L14 34C12 41 22 43 24 36C23 44 34 45 35 37C37 43 46 40 45 33C49 37 55 33 53 27L50 20Q47 13 40 9Z"/>
    <path fill="#f6c596" stroke="none" d="M15 35Q19 38 24 33V36Q20 42 15 37M25 37Q30 40 35 34V37Q30 45 25 37M36 35Q41 37 44 32V35Q41 41 36 35M46 30Q50 32 52 27V30Q51 35 46 30"/>
    <path stroke="#805143" stroke-width="2.2" d="M16 27l2-4m6 13 1-8m10 9v-9m10 5-2-8"/>
    <g transform="rotate(6 31 7)">
      <rect x="19" y="2" width="25" height="10" rx="4" fill="#7796ff"/>
      <path d="M24 6h8" stroke="#e5edff" stroke-width="2.4"/>
    </g>
  </svg>`
  const animations = []
  function animate(el, frames, duration) {
    const animation = el.animate(frames, { duration, fill: 'both' })
    animations.push(animation)
    return animation
  }
  signal.addEventListener('abort', () => {
    for (const animation of animations) animation.cancel()
    hand.remove()
  }, { once: true })
  if (quiet) {
    note('press')
    animate(portrait, [{ outline: '3px solid #4d6bfe' }, { outline: '3px solid #4d6bfe' }], 1)
    return () => animate(portrait, [{ opacity: 1 }], 260).finished
  }

  button.append(hand)
  const press = animate(portrait, [
    frame(0, squeeze(0)), frame(.14, squeeze(.29)), frame(1, squeeze(.72)),
  ], hold)
  const touch = animate(hand, [
    { ...frame(0, 'translateY(-10%) scale(.94)'), opacity: 0 },
    { ...frame(.14, 'translateY(29%)'), opacity: 1 },
    frame(1, 'translateY(72%) scale(1.04,.91)'),
  ], hold)

  const partner = peer?.querySelector('.av-image')
  const crouch = partner && partner.animate([
    { transform: squeeze(0) }, { transform: squeeze(.29) },
  ], { delay: joinAfter, duration: hold - joinAfter, easing: 'ease-out', fill: 'forwards' })
  if (crouch) animations.push(crouch)
  note('press', 25)
  return () => {
    const power = Math.min(1, (press.currentTime || 0) / hold)
    const height = new DOMMatrix(getComputedStyle(portrait).transform).d
    const depth = Math.max(.26, 1 - height)
    const start = getComputedStyle(hand).transform
    const opacity = getComputedStyle(hand).opacity
    press.cancel()
    touch.cancel()
    const duration = 430 + 320 * power
    // A quick click needs a brief follow-through. A held portrait is already loaded.
    const contact = height > .74 ? 34 : 0
    note('release', contact, power)
    const responses = []
    if (crouch && crouch.currentTime <= joinAfter) crouch.cancel()
    else if (crouch) {
      const compression = 1 - new DOMMatrix(getComputedStyle(partner).transform).d
      crouch.cancel()
      responses.push(animate(partner, rebound(compression), duration).finished)
      if (compression > .1) note('partner', 98)
    }
    animate(hand, [
      { ...frame(0, start), opacity },
      { ...frame(contact / 190, `translateY(${depth * 100}%)`), opacity: 1 },
      { ...frame(1, 'translateY(-38%) scale(.94)'), opacity: 0 },
    ], 190)
    const bounce = rebound(depth)
    if (contact) {
      bounce[0].offset = contact / duration
      bounce.unshift(frame(0, squeeze(1 - height)))
    }
    responses.push(animate(portrait, bounce, duration).finished)
    return Promise.allSettled(responses)
  }
}
