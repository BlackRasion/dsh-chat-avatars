// The portrait lands like a stamp. The check and two paper stars stay
// inside the composer margin, independent of the user's artwork.
export function seal(origin, signal, quiet) {
  const mark = document.createElement('span')
  mark.className = 'av-seal'
  mark.setAttribute('aria-hidden','true')
  mark.innerHTML = `<svg viewBox="0 0 80 80" fill="none">
    <circle cx="40" cy="40" r="27" stroke="#739aff" stroke-width="2"/>
    <g fill="#ffca54" stroke="#fff1b2" stroke-linejoin="round">
      <path d="M13 9Q14 18 22 19Q14 20 13 29Q11 20 4 19Q11 18 13 9Z"/>
      <path d="M53 3Q54 9 60 10Q54 11 53 17Q52 11 46 10Q52 9 53 3Z"/>
    </g>
    <g transform="translate(59 57)">
      <circle r="13" fill="#4169fa" stroke="white" stroke-width="2.5"/>
      <path d="M-6 0l4 4 8-9" stroke="white" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" pathLength="1"/>
    </g></svg>`
  origin.append(mark)
  const animations = []
  signal.addEventListener('abort', () => {
    animations.forEach(a => a.cancel())
    mark.remove()
  }, { once:true })
  function run(el, frames, duration, delay = 0) {
    animations.push(el.animate(frames, {duration, delay, fill:'both', easing:'ease-out'}))
  }
  if (!quiet) {
    run(origin.firstElementChild, [
      'none','scale(1.11,.82)','translateY(-31%) rotate(-10deg) scale(.94,1.08)',
      'translateY(3%) scale(1.16,.74)','translateY(-5%) rotate(4deg)','none',
    ].map((transform,i) => ({ transform, offset:[0,.13,.36,.59,.8,1][i], easing:'ease-in-out' })), 745)
    const [ring, stars, stamp] = mark.querySelector('svg').children
    run(ring, {transform:['scale(.68)','scale(1.45)'],opacity:[0,1,0]}, 490, 310)
    run(stars, {transform:['translateY(10px) scale(.5)','scale(1.07)','translateY(-5px)'],opacity:[0,1,0]}, 610, 326)
    run(stamp, {scale:['0','1.24','.94','1']}, 370, 310)
    run(stamp.lastElementChild, {strokeDasharray:['0 1','1 1']}, 195, 415)
  }
  run(mark, {opacity:[1,0]}, 180, 1120)
  return Promise.allSettled(animations.map(a => a.finished))
}
