// Project the two rounded squares onto the line of travel. The straight
// edges and the rounded corners contribute separately, even on a diagonal.
export function dragLimit(dx, dy, size, radius) {
  const distance = Math.hypot(dx,dy)
  if (!distance) return 0
  const round = 2*radius
  const span = size*(round + (1-round)*(Math.abs(dx)+Math.abs(dy))/distance)
  const gap = Math.max(12,size*.32)
  // A long, nearly horizontal approach may clear the flat side first.
  const side = (size+gap)*distance/Math.max(Math.abs(dx),Math.abs(dy))
  return Math.max(0,1-Math.min(span+gap,side)/distance)
}

// Judge the pointer independently of the spring. Allow more room on long
// crossings, but require clear forward travel even on narrow screens.
export function inReach(fraction, cross, distance, size, ready) {
  const slack = ready ? 14 : 0
  const reach = Math.max(82, size * 1.65, Math.min(152, distance * .21))
  const remaining = (1 - fraction) * distance
  return fraction >= (ready ? .49 : .57) &&
    remaining <= reach + slack && remaining >= -Math.max(58, size) - slack &&
    Math.abs(cross) <= Math.max(72, size * 1.4) + slack
}

// Travel is measured in fractions of the distance between centers. The
// slope falls from 1 to 0 at peak. Extra input loads the spring instead.
export function resistance(fraction,limit) {
  const peak = 1-Math.min(.25,(1-limit)*.55)
  const t = Math.max(0,Math.min(1,fraction/peak))
  const travel = peak*t - (peak-limit)*t**(peak/(peak-limit))
  const load = Math.max(0,Math.min(1,(fraction-peak)/(1-peak)))
  return {travel,peak,pressure:load*load*(3-2*load)}
}

// Exact damped spring over dt seconds with a fixed target. The first crest
// comes after ~140 ms. Changes of direction preserve position and velocity.
export function spring({pressure,velocity,target},dt) {
  const decay = 16, frequency = 22
  const offset = pressure-target
  const envelope = Math.exp(-decay*dt)
  const cos = Math.cos(frequency*dt), sin = Math.sin(frequency*dt)
  const b = (velocity+decay*offset)/frequency
  return {
    pressure:target+envelope*(offset*cos+b*sin),
    velocity:envelope*(velocity*cos-(frequency*offset+decay*b)*sin),
  }
}
