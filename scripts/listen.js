import { interactions, face, memberFace } from '../src/motion.js'
import { instrument } from '../src/sound.js'
import { portrait } from '../src/sets.js'
import { audition, palettes } from './palettes.js'

const $ = id => document.getElementById(id)
const pair = $('pair'), team = $('team')
const image = i => 'url("' + portrait('forest', i) + '") center/cover'
const me = face('user'), ai = face('assistant')
pair.prepend(ai)
pair.append(me)
const stage = $('stage')
stage.style.setProperty('--av-user', image(1))
stage.style.setProperty('--av-assistant', image(0))
const agents = [2, 3, 4, 5].map(i => {
  const el = memberFace(String(i))
  el.firstChild.style.background = image(i)
  team.append(el)
  return el
})
// Replay the real gestures, including press/release. Only the renderer varies.
let index = 0, timer, current
const sound = instrument((...args) => audition(index, ...args))
const actions = interactions(stage, null, agents[3], sound)
actions.enable({ sound: true, pat: true })
for (const el of stage.querySelectorAll('button')) {
  el.disabled = true
  el.tabIndex = -1
}
if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.querySelector('p').textContent = '系统已开启减少动态效果。此时只播放简短提示音，完整动作试听需关闭该偏好后刷新。'
}
const rows = [
  ['轻碰', 'tap'], ['呼应', 'echo'], ['合拍', 'duet'],
  ['拍拍头', 'pat'], ['长按', 'hold'], ['接力', 'wave'], ['交接', 'relay'],
]
function stop() {
  clearTimeout(timer)
  actions.stop()
  current?.setAttribute('aria-pressed', 'false')
}
$('stop').onclick = stop
window.addEventListener('blur', stop)
document.addEventListener('keydown', e => { if (e.key === 'Escape') stop() })
function listen(button, kind, i) {
  stop()
  index = i
  current = button
  button.setAttribute('aria-pressed', 'true')
  const group = kind === 'wave' || kind === 'relay'
  pair.hidden = group
  team.hidden = !group
  $('now').textContent = button.getAttribute('aria-label')
  if (kind === 'hold') {
    const key = type => ai.dispatchEvent(new KeyboardEvent(type, { key: ' ', bubbles: true }))
    ai.disabled = false
    key('keydown')
    ai.disabled = true
    timer = setTimeout(() => {
      key('keyup')
      timer = setTimeout(stop, 830)
    }, 970)
  } else {
    actions.play(kind, group ? agents[0] : me)
    timer = setTimeout(stop, 1470)
  }
}

const colors = [['#ddf2f3','#126570'], ['#f8efcf','#795817'], ['#eee8fc','#62439d']]
const letters = 'BCD'
const picks = new Map()
const empty = $('summary').textContent
$('copy').disabled = true
for (const [name, kind] of rows) {
  const label = document.createElement('strong')
  label.textContent = name
  $('grid').append(label)
  palettes.forEach(([title], i) => {
    const button = document.createElement('button')
    button.textContent = letters[i]
    button.setAttribute('aria-label', name + ' · ' + title)
    button.setAttribute('aria-pressed', 'false')
    button.style.setProperty('--bg', colors[i][0])
    button.style.setProperty('--fg', colors[i][1])
    button.onclick = () => listen(button, kind, i)
    $('grid').append(button)
  })
  const select = document.createElement('select')
  select.setAttribute('aria-label', name + '留选')
  select.add(new Option('—', ''))
  for (const letter of letters) select.add(new Option(letter))
  select.add(new Option('无', '重做'))
  select.onchange = () => {
    if (select.value) picks.set(name, select.value)
    else picks.delete(name)
    $('summary').textContent = Array.from(picks, ([key, value]) => key + ' ' + value).join('，') || empty
    $('copy').disabled = !picks.size
    $('copy').textContent = '复制选择'
  }
  $('grid').append(select)
}
$('copy').onclick = async () => {
  if (!picks.size) return
  try {
    await navigator.clipboard.writeText($('summary').textContent)
    $('copy').textContent = '已复制'
  } catch {
    getSelection().selectAllChildren($('summary'))
    $('copy').textContent = '请手动复制'
  }
}
