import { art, initial, background } from './art.js'
import { sets, portrait, defaultSet, legacySet } from './sets.js'
import { t } from './locale.js'

// A personal choice stores the illustration, never a reference to the team setting.
export function gallery($, choose) {
  const picker = $('collection')
  const entries = new Map()
  const landscapes = Object.keys(art).map(initial)
  entries.set('landscape', landscapes)
  for (const [theme, set] of Object.entries(sets)) {
    picker.add(new Option(t(set.title), theme))
    entries.set(theme, set.samples.map(seed => ({ ...initial(), design: { theme, seed } })))
  }
  let role, theme, featured
  let buttons = []
  function show(key) {
    theme = key
    picker.value = key
    buttons = entries.get(key).map((item, i) => {
      const button = document.createElement('button')
      const image = document.createElement('i')
      image.style.background = background(item)
      button.append(image)
      const name = item.preset || sets[key].names[i]
      button.setAttribute('aria-label', t(name))
      button.title = t(name)
      if (item.preset) button.append(t(name))
      button.onclick = () => choose({ ...item })
      return button
    })
    $('gallery').replaceChildren(...buttons)
  }
  function category(item) {
    if (!item?.design) return 'landscape'
    const key = item.design.theme
    return Object.hasOwn(sets, key) ? key : legacySet
  }
  let current
  function highlight() {
    entries.get(theme).forEach((item, i) => {
      const active = item.design
        ? current.design && theme === (current.design.theme ?? legacySet) && current.design.seed % buttons.length === i
        : item.preset === current.preset
      buttons[i].setAttribute('aria-pressed', !!active)
    })
  }
  picker.onchange = () => { show(picker.value); highlight() }
  return (target, item, pack = defaultSet) => {
    // Follow undo and reset across collections without rebuilding a focused button.
    const key = category(item)
    if (target !== role || (key !== category(current) && key !== theme)) show(key)
    role = target
    current = item
    highlight()
    if (featured !== pack) {
      featured = pack
      const set = Object.hasOwn(sets, pack) ? sets[pack] : sets[defaultSet]
      $('collection-name').textContent = t(set.title)
      $('lineup').replaceChildren(...set.samples.map(seed => {
        const icon = document.createElement('i')
        icon.style.background = 'url("' + portrait(pack, seed) + '") center/cover'
        return icon
      }))
    }
  }
}
