// Review only. Match the approved pat's level and the live gesture's power.
import { bubble, score, synthesize } from '../src/foley.js'

function glass(x, u) {
  const ring = Math.exp(-5*u)
  return Math.sin(x) + ring*(.35*Math.sin(2.72*x) + .16*Math.sin(4.15*x))
}

function clap(x, u, noise, rise) {
  const attack = Math.exp(-11*u)
  return .69*bubble(x, u, noise, rise) + attack*(1.44*noise + .24*Math.sin(2.2*x))
}

function chirp(x, u, noise, bend) {
  // The pitch bends up, then curls back down just before the tail vanishes.
  const angle = x*(1 + bend*u*(1-u))
  return Math.sin(angle) + .18*Math.sin(2*angle) + .09*noise*Math.exp(-14*u)
}

export const takes = [
  ['水滴糖', '先压后弹，最接近拍拍头', bubble, [
    [0,429,79,.89,-.55], [36,482,174,1,1.42], [110,854,95,.34,.62],
  ]],
  ['柠檬汽水', '短促的一声啪，带一点气泡', ...score.five],
  ['玻璃珠', '清亮碰响，留一小段余音', glass, [
    [0,784,231,.94], [3,1175,244,.52], [14,1976,151,.20],
  ]],
  ['爪爪双拍', '两下错开，第二下更轻更高', clap, [
    [0,518,92,.86,-.38], [7,907,50,.43,-.46], [78,739,124,.65,.84],
  ]],
  ['小雀跃', '接触时轻啾，回弹时上扬', chirp, [
    [0,615,104,1,1.65], [68,820,172,.66,1.15], [82,1230,113,.22,.51],
  ]],
]

export function sample(index, rate, power = .75*.25) {
  const [,,voice,layers] = takes[index]
  return synthesize(rate,layers,voice,power)
}
