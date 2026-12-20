import { dragLimit, inReach, resistance, spring } from './repulsion.js'
import { nextPalms } from './palms.js'
import { squeeze } from './rhythm.js'

// Put the original media above DSH's clipped, virtualized rows. Its button
// keeps its layout and pointer capture. No copying or restarting animated media.
function lift(el, x, y, size, signal) {
  el.popover = 'manual'
  el.style.left = x + 'px'
  el.style.top = y + 'px'
  el.style.width = el.style.height = size + 'px'
  el.showPopover()
  signal.addEventListener('abort', () => {
    el.removeAttribute('popover')
    el.style.left = el.style.top = el.style.width = el.style.height = ''
  }, {once:true})
}

export function highFive(user, ai, animate, signal, note, drag) {
  const a = ai.getBoundingClientRect(), u = user.getBoundingClientRect()
  const chat = user.closest('[data-conversation-session]')
  const size = u.width
  const separation = .625 - .14 * cornerRatio(user)
  // A menu gesture meets halfway. After a drag, let the AI step toward
  // the release point instead of dragging both faces back to the center.
  const center = drag ? a.left + a.width * 1.22 : (a.left + u.left + (u.width+a.width)/2)/2
  const top = drag ? a.top - a.height*(chat ? .95 : .42) : (a.top + u.top)/2
  const palms = Math.max(29, Math.min(50, size))
  const meeting = {
    x: Math.max(size*1.16, Math.min(innerWidth-size*1.16, center)),
    y: Math.max(palms*.95 + 6, Math.min(innerHeight-size, top)),
  }
  const power = drag?.power ?? .75
  const hit = drag ? 155 + 35*(1-drag.pressure) : 370
  const hands = document.createElement('span')
  hands.className = 'av-five'
  hands.setAttribute('aria-hidden','true')
  hands.innerHTML = nextPalms() + '<svg viewBox="0 0 28 16"><path d="M14 1v7M3 5l5 6m17-6-5 6" stroke="#ffb321" fill="none" stroke-linecap="round" stroke-width="3"/></svg>'
  user.append(hands)
  if (chat) {
    for (const [el,rect] of [[ai,a],[user,u]]) {
      lift(el.querySelector('.av-image'), rect.left, rect.top, rect.width, signal)
    }
    lift(hands, meeting.x, meeting.y + size*.21 - palms, palms, signal)
  } else hands.style.translate = (meeting.x-u.left-u.width/2)+'px '+(meeting.y-u.top)+'px'

  signal.addEventListener('abort', () => hands.remove(), {once:true})
  const ease = 'cubic-bezier(.2,.76,.27,1)'
  for (const [index, side] of [-1,1].entries()) {
    const hand = hands.children[index]
    const pose = (x,y,angle,scale=1) => ({
      transform:'translate('+side*x+'%,'+y+'%) scale('+(-side*scale)+','+scale+') rotate('+angle+'deg)',
      easing:ease,
    })
    // Anticipation, a brief held contact, then a softer second bounce.
    const touch = pose(-4,0,4)
    const windup = drag ? 0 : hit*.31
    animate(hand, [
      {...pose(22,58,-24,.35), opacity:0},
      {...pose(14,5,-15), opacity:1, offset:.62, easing:'ease-in'},
      {...touch, opacity:1},
    ],hit-windup,windup)
    animate(hand, [
      touch, {...pose(-5,3,4,.94),offset:.12},
      {...pose(16*power,-13,-16),offset:.4},
      {...pose(16,0,-6),offset:.62,opacity:1}, {...pose(15,40,-18,.42),opacity:0},
    ],285,hit,'forwards')
    const el = index ? user : ai
    const rect = index ? u : a
    const dx = meeting.x - rect.left - rect.width/2 + side*rect.width*separation
    const dy = meeting.y - rect.top + (u.width-rect.width)/2
    const start = index && drag ? drag : {x:0,y:0,pressure:0}
    const size = rect.width
    const arc = Math.min(size*.68,Math.abs(dx-start.x)*.21)
    const image = el.querySelector('.av-image')
    const frame = (x,y,tilt,depth) => ({x,y,tilt,depth})
    // Share the portrait trajectory. The paw can flex at the wrist without
    // floating in the empty space before or after contact.
    function move(frames, duration, delay=0, fill='both') {
      animate(image,frames.map(({x,y,tilt,depth,...timing}) => ({
        ...timing,transform:`translate(${x}px,${y}px) rotate(${side*tilt}deg) ${squeeze(depth)}`
      })),duration,delay,fill)
      animate(hand,frames.map(({x,y,offset,easing}) => ({
        offset,easing,translate:`${x-dx}px ${y-dy+size*.17}px`
      })),duration,delay,fill)
    }
    const launch = drag ? 0 : index ? .26 : .32
    const approach = Array.from({length:19}, (_,i) => {
      const t = i/18
      const travel = t*t*(3-2*t)
      const lift = Math.sin(Math.PI*t)
      const x = start.x + (dx-start.x)*travel
      const y = start.y + (dy-start.y-size*.17)*travel - lift*arc
      const lean = 4*launch*(1-t) - 8*travel
      const depth = launch*.5*(1-t)**4 - .08*lift
      return {...frame(x,y,lean+start.pressure*4*(1-travel),depth-start.pressure*.07*(1-travel)),offset:launch+(1-launch)*t}
    })
    if (!drag) approach.unshift({...frame(0,0,0,0),offset:0,easing:'ease-in-out'})
    move(approach,hit)
    el.classList.add('av-airborne')
    signal.addEventListener('abort',()=>el.classList.remove('av-airborne'),{once:true})
    // Transfer the impulse outwards, arc home, then absorb the landing.
    const rise = Math.min(size*.6,Math.abs(dx)*.17) + size*.12*power
    move([
      frame(dx,dy-size*.17,-8,0),
      {...frame(dx,dy-size*.13,-6,.105*power),offset:.09,easing:'ease-out'},
      {...frame(dx+side*size*.06,dy-size*.22,-4,-.03),offset:.21,easing:'ease-in'},
      {...frame(dx*.55+side*size*.09*power,dy*.55-rise,11*power,-.065*power),offset:.48,easing:'ease-out'},
      {...frame(0,0,0,.13*power),offset:.76,easing:ease},
      {...frame(0,-size*.035*power,-3*power,-.035*power),offset:.88,easing:'ease-in-out'},
      frame(0,0,0,0),
    ],510,hit,'forwards')
  }
  animate(hands.lastElementChild,[{transform:'scale(.3)',opacity:0},{transform:'translateY(-24%)',opacity:1,offset:.28},{transform:'translateY(-65%)',opacity:0}],280,hit-18)
  note('five',hit,power*.25)
}

function cornerRatio(el) {
  return (parseFloat(getComputedStyle(el).getPropertyValue('--av-radius')) || 0)/100
}

// One gesture owns the listeners, including when a streaming row is replaced.
export function dragFive(event, user, ai, takeOver, play, ended) {
  const a = user.getBoundingClientRect(), b = ai.getBoundingClientRect()
  const dx = b.x+b.width/2-a.x-a.width/2, dy = b.y+b.height/2-a.y-a.height/2
  const limit = dragLimit(dx,dy,Math.max(a.width,b.width),cornerRatio(user))
  if (!limit) return
  const distance = Math.hypot(dx,dy)
  const life = new AbortController()
  const options = {signal:life.signal, capture:true}
  const image = user.querySelector('.av-image')
  const drag = {
    id:event.pointerId, x:event.clientX, y:event.clientY, dx, dy, limit, distance,
    size:a.width, pressure:0, velocity:0, frame:0,
  }
  let returning = false
  user.setPointerCapture(drag.id)
  function reset() {
    if (life.signal.aborted) return
    life.abort()
    ended?.()
    cancelAnimationFrame(drag.frame)
    if (user.hasPointerCapture(drag.id)) user.releasePointerCapture(drag.id)
    image.style.transform = ''
    user.classList.remove('av-dragging')
    ai.classList.remove('av-ready')
  }
  // Track the pointer directly. Only the short push-back has inertia.
  function paint() {
    const {dx,dy,distance,size,travel,side,pressure} = drag
    const push = Math.max(0,pressure)
    const progress = travel - push*Math.min(travel*.24,(size*.21+3)/distance)
    const x = dx*progress - dy*side/distance
    const y = dy*progress + dx*side/distance
    drag.pose = {x,y,pressure:push}
    image.style.transform = `translate(${x}px,${y}px) rotate(${push*4}deg) ${squeeze(-push*.07)}`
  }
  function tick(now) {
    const elapsed = Math.max(0,now-drag.time)/1000
    drag.time = now
    const {pressure,velocity} = spring(drag,elapsed)
    const moving = Math.abs(pressure-drag.target) > .001 || Math.abs(velocity) > .03
    drag.pressure = moving ? pressure : drag.target
    drag.velocity = moving ? velocity : 0
    drag.frame = moving ? requestAnimationFrame(tick) : 0
    paint()
  }
  document.addEventListener('pointermove', e => {
    if (returning || drag.id !== e.pointerId) return
    if (!user.isConnected || !ai.isConnected) return reset()
    const {x,y,dx,dy,limit,distance,size} = drag
    const fraction = ((e.clientX-x)*dx+(e.clientY-y)*dy)/(dx*dx+dy*dy)
    if (!drag.pose) {
      if (fraction*distance < 6) return
      takeOver()
      if (user.closest('[data-conversation-session]')) lift(image,a.left,a.top,size,life.signal)
    }
    const {travel,pressure} = resistance(fraction,limit)
    const cross = ((e.clientY-y)*dx-(e.clientX-x)*dy)/distance
    // A little lateral freedom follows the hand without letting square
    // corners clip at the closest point of the approach.
    const slack = Math.min(size*.36, (limit-travel)*distance*.55, travel*distance*.5)
    drag.side = slack*Math.tanh(cross/(size*.65))
    drag.travel = travel
    drag.target = pressure
    if (!drag.frame && drag.target !== drag.pressure) {
      drag.time = performance.now()
      drag.frame = requestAnimationFrame(tick)
    }
    paint()
    user.classList.add('av-dragging')
    // Arm on intent, not rendered position. A recoil must never disarm.
    const ready = ai.classList.contains('av-ready')
    ai.classList.toggle('av-ready', inReach(fraction, cross, distance, size, ready))
  }, options)
  document.addEventListener('pointerup',e => {
    if (returning || drag.id !== e.pointerId) return
    const ready = ai.classList.contains('av-ready')
    const {pose,target} = drag
    if (ready && pose && ai.isConnected && user.isConnected) {
      reset()
      play({...pose,power:.72+.48*target})
    } else if (pose) {
      cancelAnimationFrame(drag.frame)
      returning = true
      const back = image.animate([{transform:image.style.transform},{transform:'none'}],
        {duration:340,easing:'cubic-bezier(.22,.88,.3,1.09)'})
      life.signal.addEventListener('abort',()=>back.cancel(),{once:true})
      back.finished.then(reset,reset)
    } else reset()
  }, options)
  for (const type of ['pointercancel','lostpointercapture']) {
    document.addEventListener(type,e=>{ if (!returning && drag.id === e.pointerId) reset() },options)
  }
  return reset
}
