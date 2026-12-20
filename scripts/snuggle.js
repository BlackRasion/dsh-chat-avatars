import { phrase, sunday, smooth } from '../src/sunday.js'
// Review only. The guest arrives at 240 ms, touches at 540 ms and leans
// back in at 840 ms. Each score owns its articulation, including silence.
export const variants = [
  ['多一颗心', '两个短短的游戏音，贴上时拼成一颗心。'],
  ['跳跳糖', '一根弦跳过来，另外几根紧跟着拨响。'],
  ['桃色云朵', '两片和弦一收一放，像一起鼓起脸颊。'],
  ['磁力贴', '两条滑音从两端靠拢，刚好吸在一起。'],
  ['星期天', '错开半拍的小节奏，回蹭时再补最后一音。'],
]

const { sin, exp, min } = Math
export function sketch(rate, id) {
  if (id === 4) return sunday(rate)
  return phrase(rate, tone => {
    if (id === 0) {
      // A band-limited pulse and an octave triangle. Staggered gate lengths
      // turn the last pair into a single chord rather than a notification.
      const pulse = (x, u) => (.78 * sin(x) + .26 * sin(3*x) + .11 * sin(5*x)
        + .16 * sin(2*x)) * (1 - .52 * u)
      const triangle = x => sin(x) - sin(3*x)/9 + sin(5*x)/25
      tone(311, 69, 76, .34, 4, 19, pulse)
      tone(386, 77, 79, .45, 4, 20, pulse)
      tone(516, 219, 72, .72, 6, 80, triangle)
      tone(524, 148, 83, .69, 5, 58, pulse)
      tone(676, 61, 81, .32, 4, 19, pulse)
      tone(815, 183, 84, .48, 6, 79, pulse)
      tone(821, 165, 76, .42, 7, 77, triangle)
    } else if (id === 1) {
      // Triangular string displacement at 23% of the length. Upper partials
      // lose energy faster; the second course is slightly detuned.
      function string(at, midi, volume, ms) {
        for (let h = 1; h <= 10; h++) {
          const partial = sin(.23 * Math.PI * h) / (h * h)
          const pitch = midi + 12 * Math.log2(h * (1 + .00007 * h * h))
          tone(at, ms, pitch, volume * partial, 2.8, 52, (x, u) =>
            (sin(x) + .34 * sin(1.004 * x)) * exp(-u * (4.1 + .91 * h)))
        }
      }
      string(363, 69, .46, 207)
      string(504, 62, .93, 398)
      string(518, 69, .68, 366)
      string(536, 73, .74, 421)
      string(555, 78, .82, 387)
      string(835, 76, .39, 250)
    } else if (id === 2) {
      // A detuned synth with a moving harmonic cutoff. Lift into a major
      // seventh, leave a short gap, then answer with an inversion.
      const pad = (x, u) => .6 * sin(.994*x) + .55 * sin(1.006*x)
        + (1 - u) * (.33 * sin(2*x) + .15 * sin(3*x) + .08 * sin(4*x))
      for (const pitch of [53, 60, 64, 69, 72]) {
        tone(425, 334, pitch, pitch === 53 ? .78 : .56, 106, 187, pad,
          u => 1 - .095 * exp(-11*u) + .014 * sin(2 * Math.PI * u))
      }
      for (const pitch of [60, 64, 67, 74]) {
        tone(781, 350, pitch, .34, 53, 263, pad, u => 1 + .036 * exp(-15*u))
      }
    } else if (id === 3) {
      // Counter-motion converges on a perfect unison; a tiny spring overshoot
      // separates the voices into a third on the second lean.
      const ribbon = (x, u) => sin(x + .48 * sin(x) * (1-u)) + .1 * sin(2*x)
      for (const side of [-1, 1]) {
        tone(372, 333, 76, .56, 143, 151, ribbon, u => {
          const t = u * 2.2
          return 1 + side * (.37 * (1 - smooth(min(1,t))) - .037 * sin(7*t) * exp(-t))
        })
      }
      tone(781, 155, 76, .29, 33, 93, ribbon)
      tone(783, 167, 79, .39, 35, 101, ribbon, u => 1 - .17 * exp(-12*u))
    } else throw Error('Unknown sketch')
  })
}
