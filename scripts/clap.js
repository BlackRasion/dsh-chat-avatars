import { takes, sample } from './claps.js'
import { render } from '../src/foley.js'
import { instrument } from '../src/sound.js'
import { face } from '../src/motion.js'
import { highFive, dragFive } from '../src/five.js'
import { pat } from '../src/pat.js'
import { portrait } from '../src/sets.js'

const $ = id => document.getElementById(id)
const scene = $('scene')
const ai = face('assistant'), user = face('user')
scene.append(ai,user)
ai.disabled = true
user.setAttribute('aria-label','拖向白兔或点按重播')
scene.style.setProperty('--av-assistant','url("'+portrait('forest',1)+'") center/cover')
scene.style.setProperty('--av-user','url("'+portrait('forest',3)+'") center/cover')
const sound = instrument((rate, cue, power) =>
  typeof cue === 'number' ? sample(cue,rate,power) : render(rate,cue,power))

function waveform(samples) {
  const lines = []
  for (let i=0;i<32;i++) {
    // A common 250 ms timeline and amplitude scale for all five previews.
    const block = samples.subarray(i*375,(i+1)*375)
    const h = Math.max(.4, Math.min(14,Math.max(...block,-Math.min(...block))*98))
    lines.push('M'+(i*4+2)+' '+(16-h)+'v'+2*h)
  }
  return '<svg viewBox="0 0 128 32" aria-hidden="true"><path d="'+lines.join('')+'"/></svg>'
}

let chosen = 0, active, timer, current
const buttons = takes.map(([title,description],i) => {
  const el = document.createElement('button')
  el.className = 'take'
  el.setAttribute('aria-pressed','false')
  el.innerHTML = `<b>${i+1}</b><span><strong>${title}</strong><small>${description}</small></span>
    ${waveform(sample(i,48000))}<i aria-hidden="true">▶</i>`
  el.onclick = () => play(i)
  $('takes').append(el)
  return el
})
const quiet = matchMedia('(prefers-reduced-motion: reduce)')
const dry = $('dry')
function stop() {
  clearTimeout(timer)
  active?.abort()
  active = null
  current?.setAttribute('aria-pressed','false')
  current = null
  $('now').textContent = '选择一个声音'
}
let reset, dragged
function cancelDrag() { reset?.(); reset = null }
user.addEventListener('pointerdown', e => {
  if (user.disabled || e.button !== 0 || !e.isPrimary) return
  halt()
  dragged = false
  reset = dragFive(e,user,ai,()=>{dragged=true},drag=>play(chosen,false,drag))
})
function play(id, sequence = false, drag) {
  stop()
  cancelDrag()
  const reference = typeof id === 'string'
  if (!reference) chosen = id
  current = reference ? $(id) : buttons[id]
  current.setAttribute('aria-pressed','true')
  $('now').textContent = reference ? current.textContent : (id+1)+'　'+takes[id][0]
  active = new AbortController()
  const {signal} = active
  const note = (cue,delay,power) => sound.note(signal,cue,delay,power)
  const animate = (el,frames,duration,delay=0,fill='both') => {
    const animation = el.animate(frames,{duration,delay,fill})
    signal.addEventListener('abort',()=>animation.cancel(),{once:true})
  }
  if (id === 'pat' || id === 'hold') {
    const hold = id === 'hold'
    const delay = hold ? 970 : 85
    if (dry.checked) {
      note('press')
      note('release',delay,hold ? 1 : .09)
      if (hold) note('partner',delay+98)
    } else {
      const release = pat(ai,signal,false,user,note)
      timer = setTimeout(release,delay)
    }
    return
  }
  const cue = reference ? 'chord' : chosen
  if (dry.checked) note(cue,0,.75*.25)
  else highFive(user,ai,animate,signal,(_,delay,power)=>note(cue,delay,power),drag)
  if (sequence && id+1 < buttons.length) {
    timer = setTimeout(()=>play(id+1,true),dry.checked ? 950 : 1350)
  }
}
function halt() { stop(); cancelDrag() }
function mode() {
  halt()
  dry.disabled = quiet.matches
  if (quiet.matches) dry.checked = true
  user.disabled = dry.checked
  $('hint').textContent = dry.checked ? '只听声音 · 点击下方任意版本' : '点下方试听，也可以把橘猫拖向白兔'
}
mode()
dry.onchange = mode
quiet.addEventListener('change',mode)
scene.addEventListener('click',e=>{ if (user.contains(e.target) && (!dragged || !e.detail)) play(chosen) })
for (const id of ['old','pat','hold']) $(id).onclick = () => play(id)
$('all').onclick = () => play(0,true)
$('stop').onclick = halt
document.addEventListener('keydown',e=>{
  if (e.key === 'Escape') halt()
  if (!e.repeat && !e.altKey && !e.ctrlKey && !e.metaKey && /^[1-5]$/.test(e.key)) play(+e.key-1)
})
for (const event of ['visibilitychange','pagehide','blur','resize']) window.addEventListener(event,halt)
