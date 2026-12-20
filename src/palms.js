// Tiny, self-contained illustrations. Each silhouette is recognizable before
// color is added. Keep the smallest pads legible at a 14 px display width.
const paws = {
  cat: {
    coat:['#fffef9','#fff4ec','#eccadb'], edge:'#cc98aa', pad:['#ffabb1','#f16586'],
    outline:'M15 61C14 53 2 49 2 32C2 23 6 17 13 18C12 7 23 0 32 9C40 0 52 7 51 18C58 17 62 23 62 32C62 49 50 53 49 61C48 75 16 75 15 61Z',
    detail:'<path fill="#fff" opacity=".8" d="M17 52Q32 58 47 52Q45 54 44 60C43 69 21 69 20 60Q19 54 17 52"/>',
    toes:[[12,30,5,7,-26],[24,17,5.7,7.7,-12],[40,17,5.7,7.7,12],[52,30,5,7,26]],
    padShape:'M32 28C39 28 40 35 45 38C54 44 47 55 39 50Q32 54 25 50C17 55 10 44 19 38C24 35 25 28 32 28',
    glint:'M25 38Q26 35 29 34',
  },
  pup: {
    coat:['#ffd893','#efa154','#cc6e3f'], edge:'#b76539', pad:['#976253','#542f35'],
    outline:'M14 60C13 54 3 52 3 35C3 26 7 19 14 19C15 7 25 1 32 8C39 1 49 7 50 19C57 19 61 26 61 35C61 52 51 54 50 60C49 75 15 75 14 60Z',
    detail:'<path fill="#fff3d7" d="M15 46C13 40 22 37 25 30Q32 20 39 30C42 37 51 40 49 46Q46 54 48 60C47 72 17 72 16 60Q18 54 15 46Z"/>',
    toes:[[13,32,5.8,7.5,-19],[24,17,5.6,8,-6],[40,17,5.6,8,6],[51,32,5.8,7.5,19]],
    padShape:'M21 41C25 37 26 29 32 29C38 29 39 37 43 41Q52 54 39 53Q32 51 25 53Q12 54 21 41Z',
    glint:'M26 42Q27 39 29 38',
  },
  bear: {
    coat:['#ab7662','#734539','#442d36'], edge:'#482d30', pad:['#ffdbaf','#ed986f'],
    outline:'M11 59C10 52 2 49 2 31C2 21 7 15 12 14Q15 7 23 8Q32 2 41 8Q49 7 52 14C57 15 62 21 62 31C62 49 54 52 53 59C50 75 14 75 11 59Z',
    detail:'<path fill="#c78b67" d="M14 55Q22 60 24 67Q15 65 14 55M50 55Q42 60 40 67Q49 65 50 55"/>',
    toes:[[10,29,4.8,6.4,-25],[19,19,5,6.7,-13],[32,15,5.5,7,0],[45,19,5,6.7,13],[54,29,4.8,6.4,25]],
    padShape:'M13 43C13 26 51 26 51 43C51 57 13 57 13 43Z',
    glint:'M21 40Q23 37 28 37',
  },
}

const hand = '<svg data-palm="hand" viewBox="0 0 36 48"><g stroke="#754e46" stroke-width="1.7" stroke-linejoin="round"><path fill="#fff3d8" d="M11 39Q9 34 5 29L2 22Q1 16 6 17L11 22 7 11Q6 5 11 6L15 15 13 6Q13 1 18 3L21 14 21 6Q23 2 26 6L27 17 29 12Q33 9 34 14L32 26Q32 32 27 38Z"/><path d="M11 25Q17 24 19 30" fill="none" stroke="#c48260"/><rect x="7" y="35" width="22" height="9" rx="4.5" fill="currentColor"/></g></svg>'

let serial = 0
function paw(kind) {
  // IDs must be unique across simultaneous scenes and both sides of a clap.
  const id = 'av-paw-' + ++serial
  const {coat,edge,pad,outline,detail,toes,padShape,glint} = paws[kind]
  const pads = toes.map(([x,y,rx,ry,angle]) =>
    `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" transform="rotate(${angle} ${x} ${y})"/>`).join('')
  return `<svg data-palm="${kind}" viewBox="0 0 64 76">
    <defs>
      <linearGradient id="${id}" x2=".32" y2="1"><stop stop-color="${coat[0]}"/><stop offset=".56" stop-color="${coat[1]}"/><stop offset="1" stop-color="${coat[2]}"/></linearGradient>
      <linearGradient id="${id}-pad" x2=".18" y2="1"><stop stop-color="${pad[0]}"/><stop offset="1" stop-color="${pad[1]}"/></linearGradient>
    </defs>
    <path d="${outline}" fill="url(#${id})" stroke="${edge}" stroke-width="2.15"/>
    ${detail}
    <g fill="url(#${id}-pad)">${pads}<path d="${padShape}"/></g>
    <path d="${glint}" fill="none" stroke="#fff" stroke-opacity=".56" stroke-linecap="round" stroke-width="3"/>
  </svg>`
}

const kinds = [...Object.keys(paws), 'hand']
const last = [null, null]
export function nextPalms() {
  return last.map((previous, side) => {
    const choices = kinds.filter(kind => kind !== previous)
    const kind = choices[Math.floor(Math.random() * choices.length)]
    last[side] = kind
    return kind === 'hand' ? hand : paw(kind)
  }).join('')
}
