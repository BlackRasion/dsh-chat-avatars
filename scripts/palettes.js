import { score, synthesize, bubble, wood, pixel } from '../src/foley.js'

const drops = {
  tap: score.tap[1],
  call: [[0, 365, 156], [70, 716, 93, .3]],
  answer: [[0, 624, 137], [67, 853, 94, .43]],
  first: [[0, 328, 151]],
  second: [[0, 415, 141]],
  chord: [[0, 491, 187]],
  harmony: [[20, 656, 190, .7]],
  press: score.press[1],
  release: score.release[1],
  partner: score.partner[1],
  wave: [[0, 351, 143], [176, 474, 136, .8], [339, 680, 105, .61]],
  relay: [[0, 352, 208], [311, 711, 165], [378, 921, 105, .32]],
}
const mallets = {
  tap: [[0, 523, 254], [15, 784, 182, .19]],
  call: [[0, 392, 212], [94, 494, 199, .72]],
  answer: [[0, 659, 241], [120, 587, 210, .62]],
  first: score.first[1],
  second: score.second[1],
  chord: score.chord[1],
  harmony: score.harmony[1],
  press: [[0, 247, 132], [6, 494, 81, .16]],
  release: [[0, 392, 244], [68, 587, 260, .58]],
  partner: [[0, 784, 271, .5]],
  wave: score.wave[1],
  relay: [[0, 330, 177], [57, 494, 215, .56], [314, 659, 286]],
}
const consoleKeys = {
  tap: [[0, 659, 78], [43, 988, 84, .66]],
  call: score.call[1],
  answer: score.answer[1],
  first: [[0, 330, 150]],
  second: [[0, 392, 153]],
  chord: [[0, 494, 190]],
  harmony: [[36, 659, 184], [101, 988, 150, .43]],
  press: [[0, 330, 73], [35, 220, 90, .81]],
  release: [[0, 330, 83], [43, 440, 95], [87, 659, 155]],
  partner: [[0, 880, 175, .65]],
  wave: [[0, 294, 115], [167, 440, 115], [334, 587, 115], [501, 880, 145]],
  relay: score.relay[1],
}

export const palettes = [
  ['水滴', drops, bubble],
  ['木琴', mallets, wood],
  ['街机', consoleKeys, pixel],
]
export function audition(index, rate, cue, power) {
  const [, score, voice] = palettes[index]
  return synthesize(rate, score[cue], voice, power)
}
