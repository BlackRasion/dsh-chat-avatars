// One phrase covers the visit, including the initial pause before takeoff.
const tau = 2 * Math.PI
const { sin, exp, min, max, abs } = Math
const hz = midi => 440 * 2 ** ((midi - 69) / 12)
export const smooth = x => x * x * (3 - 2 * x)

export function phrase(rate, play) {
  const out = new Float32Array(Math.round(rate * 1.32))
  function tone(at, length, pitch, gain, attack, tail, voice, bend) {
    const start = Math.round(rate * at / 1000)
    const n = Math.round(rate * length / 1000)
    const step = tau * hz(pitch) / rate
    let phase = 0
    for (let i = 0; i < n; i++) {
      const u = i / n
      const envelope = smooth(min(1, u * length / attack, (1 - u) * length / tail))
      out[start + i] += gain * envelope * voice(phase, u)
      phase += step * (bend ? bend(u) : 1)
    }
  }

  play(tone)

  let energy = 0, peak = 0
  for (const v of out) {
    energy += v * v
    peak = max(peak, abs(v))
  }
  const gain = min(.21 / peak, .024 * Math.sqrt(rate * .20 / energy))
  for (let i = 0; i < out.length; i++) out[i] *= gain
  return out
}

export function sunday(rate) {
  return phrase(rate, tone => {
    // Syncopated FM electric piano with a muted offbeat and a high answer.
    const keys = (x, u) => sin(x + 1.12 * exp(-12*u) * sin(2*x)) * exp(-3.8*u)
    const bass = (x, u) => (sin(x) + .42 * sin(2*x)) * exp(-3.3*u)
    tone(279, 161, 57, .64, 9, 44, bass)
    tone(359, 95, 73, .43, 4, 33, keys)
    for (const pitch of [61, 68, 71, 76]) tone(512, 297, pitch, .5, 6, 68, keys)
    tone(675, 122, 64, .44, 8, 32, bass)
    tone(822, 292, 78, .44, 7, 80, keys)
    tone(830, 262, 73, .36, 6, 65, keys)
  })
}
