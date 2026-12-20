import { sketch, variants } from './snuggle.js'
import { instrument } from '../src/sound.js'
import { face, interactions } from '../src/motion.js'
import { portrait } from '../src/sets.js'

const scene = document.querySelector('#scene')
const fox = face('assistant'), bunny = face('user')
scene.append(fox, bunny)
fox.disabled = bunny.disabled = true
scene.style.setProperty('--av-assistant', 'url("' + portrait('forest', 0) + '") center/cover')
scene.style.setProperty('--av-user', 'url("' + portrait('forest', 1) + '") center/cover')
const actions = interactions(scene)
const audio = instrument(sketch)
const buttons = variants.map(([title, description], i) => {
  const button = document.createElement('button')
  button.className = 'take'
  button.setAttribute('aria-pressed', 'false')
  button.innerHTML = `<b>${i + 1}</b><span><strong>${title}</strong><small>${description}</small></span>
    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3Q5 1 7 2L18 9Q19 10 18 11L7 18Q5 19 5 17Z"/></svg>`
  button.onclick = () => play(i)
  document.querySelector('#takes').append(button)
  return button
})
let group, timer
function stop() {
  clearTimeout(timer)
  group?.abort()
  actions.stop()
  for (const button of buttons) button.setAttribute('aria-pressed', 'false')
}
function play(index, sequence = false) {
  stop()
  group = new AbortController()
  buttons[index].setAttribute('aria-pressed', 'true')
  audio.note(group.signal, index)
  actions.play('visit', bunny)
  timer = setTimeout(() => {
    if (sequence && index + 1 < buttons.length) play(index + 1, true)
    else stop()
  }, sequence ? 1780 : 1440)
}
document.querySelector('#all').onclick = () => play(0, true)
document.querySelector('#stop').onclick = stop
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') stop()
  if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && /^[1-5]$/.test(e.key)) play(+e.key - 1)
})
for (const type of ['resize','scroll','blur','pagehide']) window.addEventListener(type, stop)
document.addEventListener('visibilitychange', stop)
