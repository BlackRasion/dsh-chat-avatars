// Sample once per gesture. WAAPI runs the motion without a JS frame loop.
export const beat = 310
export const joinAfter = 420
export const squeeze = depth => `scale(${1 + depth * .45}, ${1 - depth})`

// Damped oscillator starting from rest. Keep the first overshoot proportional
// to actual compression and settle exactly at the original size.
export function rebound(depth) {
  return Array.from({ length: 49 }, (_, i) => {
    const phase = i * Math.PI / 8
    const displacement = Math.exp(-.19 * phase) * (Math.cos(phase) + .19 * Math.sin(phase))
    return { transform: squeeze(depth * displacement * (1 - (i / 48) ** 4)) }
  })
}

// Anticipate, follow a parabola in flight, absorb the landing at the feet.
export function jump(direction, strength = 1) {
  const frames = [{ transform: 'none', easing: 'ease-in-out' },
    { transform: squeeze(.21 * strength), offset: .18, easing: 'ease-in' }]
  for (let i = 0; i <= 16; i++) {
    const t = i / 16
    const arc = 4 * t * (1 - t) * strength
    const lean = direction * arc
    frames.push({
      offset: .25 + t * .39,
      transform: `translate(${lean * 9}%,${-arc * 29}%) rotate(${lean * 15}deg) ${squeeze(-.1 * strength * (1 - arc))}`,
    })
  }
  frames.push({ transform: squeeze(.14 * strength), offset: .71, easing: 'ease-in-out' },
    { transform: squeeze(-.035 * strength), offset: .85, easing: 'ease-in-out' },
    { transform: 'none' })
  return frames
}

export function duet(origin, peer, animate, signal, note) {
  function step(el, delay, strong, cue) {
    const side = el.dataset.who === 'user' ? -1 : 1
    const mark = document.createElement('span')
    mark.className = 'av-note'
    mark.setAttribute('aria-hidden', 'true')
    mark.innerHTML = `<svg viewBox="0 0 28 28"><path fill="${strong ? '#ffca54' : side < 0 ? '#ff927a' : '#6aded2'}" d="M13 18V3Q14 1 16 3Q17 6 22 7Q28 9 23 16Q22 11 17 12V21C17 27 4 29 4 23Q4 17 13 18Z"/></svg>`
    el.append(mark)
    signal.addEventListener('abort', () => mark.remove(), { once: true })
    animate(el.querySelector('.av-image'), jump(side, strong ? 1 : .64), strong ? 550 : 390, delay, 'none')
    animate(mark, [
      { transform: 'scale(.25)', opacity: 0 },
      { transform: `translateY(-25%) rotate(${-side * 14}deg) scale(1.1)`, opacity: 1, offset: .27 },
      { transform: `translate(${side * 32}%,-65%) rotate(${side * 12}deg) scale(.75)`, opacity: 0 },
    ], strong ? 440 : 310, delay + 75)
    note(cue, delay + 80)
  }
  step(origin, 0, false, 'first')
  if (peer) step(peer, beat, false, 'second')
  step(origin, beat * 2, true, 'chord')
  if (peer) step(peer, beat * 2, true, 'harmony')
}
