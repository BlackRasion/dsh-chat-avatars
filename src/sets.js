// Local paintings and 64-unit vector portraits. Fixed variant slots keep an existing identity stable.
const circle = (x, y, r, color) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#${color}"/>`
const shape = (d, color) => `<path d="${d}" fill="#${color}"/>`
const stroke = (d, color, width = 2) => `<path d="${d}" fill="none" stroke="#${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`
const pick = (list, i) => list[i % list.length]

function tide(v, t) {
  const sky = pick(['716dd7','3594b3','203e6c','db6d68','8358ae','276a88'], v)
  const sun = pick([
    circle(32,27,17,'fff6c0'),
    shape('M42 6A18 18 0 1 0 53 31 17 17 0 0 1 42 6','fff2b9'),
    shape('M32 3 36 20 52 25 36 29 32 45 28 29 12 25 28 20','a6ffee'),
    circle(32,29,16,'ffda8c') + stroke('M10 29h44M13 35h38',sky,3),
    circle(32,26,14,'ffb3ba') + '<ellipse cx="32" cy="26" rx="26" ry="6" fill="none" stroke="#fff2d9" stroke-width="3" transform="rotate(-26 32 26)"/>',
    shape('M20 27q-7-8 1-14 5-5 11-1 8-9 15 1 8 1 6 10-2 5-9 4Z','fff9ee') + stroke('M26 32l-4 6m15-6-4 6m15-6-4 6','9cf8fc',3),
  ],v)
  const wave = pick(['6ef5d3','ffbd91','abe2ff','ff92b5'], t)
  return shape('M0 0h64v64H0Z',sky) + sun +
    shape('M0 40q11-7 31 0t33-4v30H0Z',wave) +
    shape('M0 45q19 13 37 1t27 2v20H0Z','153b60') +
    stroke('M14 55q7 2 15-1',wave,2)
}

const samples = [0, 7, 14, 21, 28, 35]
function collection(title, names, key, lead) {
  const members = lead == null ? null : samples.filter((_, index) => index !== lead)
  return { title, names, samples, lead, members, paintings: samples.map((_, i) => key + '/' + i + '.webp') }
}

export const sets = {
  forest: collection('林间来客', ['狐狸', '白兔', '棕熊', '橘猫', '猫头鹰', '熊猫'], 'forest'),
  tide: { title: '海上天文台', samples, names: ['满月','新月','海星','夕阳','土星','阵雨'], draw: tide, colors: ['193958'] },
  radio: collection('电波小队', ['电视机', '宇航员', '磁带机', '信使', '猫耳电台', '蓝调DJ'], 'radio'),
  bloom: collection('花园野餐', ['郁金香', '向日葵', '风铃草', '雏菊', '牡丹', '虞美人'], 'bloom'),
  whale: collection('蓝色大肥鱼', ['眨眼比耶', '敲锅', '欲言又止', '沙滩舞蹈', '骑背', '敲敲头'], 'whale', 3),
}

export const defaultSet = 'whale'
// Old personal crops without a theme always refer to Forest Friends.
export const legacySet = 'forest'

// Large data URLs otherwise get parsed again on every slider input and chat row.
// Built-in artwork is shared by the whole client, unlike per-editor uploads.
const urls = new Map()
function painting(path) {
  if (typeof __PAINTINGS__ === 'undefined') return path
  const source = __PAINTINGS__[path]
  if (source.length <= 64 * 1024) return source
  if (!urls.has(path)) {
    const binary = atob(source.slice(source.indexOf(',') + 1))
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i)
    urls.set(path, URL.createObjectURL(new Blob([bytes], { type: 'image/webp' })))
  }
  return urls.get(path)
}

export function releasePaintings() {
  for (const url of urls.values()) URL.revokeObjectURL(url)
  urls.clear()
}

export function portrait(theme, seed) {
  const set = Object.hasOwn(sets, theme) ? sets[theme] : sets[legacySet]
  const variant = seed % 6
  if (set.paintings) return painting(set.paintings[variant])
  const tone = Math.floor(seed / 6) % 6
  const backdrop = pick(set.colors, (tone + variant) % set.colors.length)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#${backdrop}"/>${set.draw(variant, tone)}</svg>`
  return 'data:image/svg+xml,' + encodeURIComponent(svg)
}
