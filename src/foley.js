import { sunday } from './sunday.js'

// Approved layers per contact in milliseconds and Hz. Alternatives stay in the review tool.
export function bubble(x, u, noise, rise = .82) {
  const phase = x * (1 + rise * u / 2)
  return Math.sin(phase) + .15 * Math.sin(2 * phase) + .05 * noise
}

function fizz(x, u, noise, rise) {
  const fast = Math.exp(-13*u)
  return bubble(x, u, noise, rise) + fast*(.34*noise + .28*Math.sin(3.02*x))
}

export function wood(x, u, noise) {
  return Math.sin(x) + Math.exp(-9 * u) * (.32 * Math.sin(3.96 * x) + .18 * Math.sin(6.25 * x) + .23 * noise)
}

export function pixel(x, u) {
  return Math.tanh(2.3 * Math.sin(x)) * (1 - u) + .21 * Math.sin(x / 2)
}

export const score = {
  five: [fizz, [[0, 968, 53, .71, -.84], [9, 568, 109, 1, 1.18], [34, 1320, 59, .24, .26]]],
  tap: [bubble, [[0, 544, 120]]],
  press: [bubble, [[0, 356, 110, 1, -.54]]],
  release: [bubble, [[0, 367, 216, 1, 1.34], [98, 634, 97, .38]]],
  partner: [bubble, [[0, 786, 106, .42]]],
  first: [wood, [[0, 349, 264]]],
  second: [wood, [[0, 440, 267]]],
  chord: [wood, [[0, 523, 358]]],
  harmony: [wood, [[8, 698, 349, .7]]],
  wave: [wood, [[0, 392, 184], [174, 494, 202], [347, 587, 225], [512, 784, 250, .68]]],
  call: [pixel, [[0, 392, 90], [54, 523, 129]]],
  answer: [pixel, [[0, 659, 92], [57, 784, 122], [114, 1047, 113, .65]]],
  relay: [pixel, [[0, 392, 103], [56, 587, 97], [315, 784, 141], [393, 1175, 134, .41]]],
}

export function render(rate, cue, power) {
  if (cue === 'visit') return sunday(rate)
  if (cue === 'seal') return synthesize(rate, [[0,523,155,.46],[78,784,290,.65],[121,1047,355,.35]], wood)
  const [voice, layers] = score[cue]
  return synthesize(rate, layers, voice, power)
}

export function synthesize(rate, layers, voice, power = 0) {
  const end = Math.max(...layers.map(([start,, length]) => start + length))
  const out = new Float32Array(Math.ceil(rate * end / 1000))
  let seed = 5723
  for (const [start, hz, length, gain = 1, color] of layers) {
    const offset = Math.round(start * rate / 1000)
    const n = Math.min(out.length - offset, Math.round(length * rate / 1000))
    let low = 0, high = 0
    const pitch = hz * (1 + .29 * power)
    for (let i = 0; i < n; i++) {
      seed = Math.imul(1664525, seed) + 1013904223 | 0
      low += Math.min(1, 9000 / rate) * (seed / 2147483648 - low)
      high += Math.min(1, 1350 / rate) * (low - high)
      const u = i / n
      const attack = Math.min(1, i * 380 / rate)
      const envelope = attack * Math.exp(-4.6 * u) * Math.min(1, 12 * (1 - u))
      out[offset + i] += gain * envelope * voice(2 * Math.PI * pitch * i / rate, u, 5 * (low - high), color)
    }
  }
  // Match short-term energy across timbres, preserving relative layer levels.
  let energy = 0, peak = 0
  for (const v of out) {
    energy += v * v
    peak = Math.max(peak, Math.abs(v))
  }
  const weight = Math.max(...layers.map(layer => layer[3] ?? 1))
  const level = Math.min(.23 / peak, weight * .023 * Math.sqrt(rate * .12 / energy))
  for (let i = 0; i < out.length; i++) out[i] *= level
  return out
}
