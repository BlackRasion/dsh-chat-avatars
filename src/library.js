import { t } from './locale.js'
import { archive, capacity, unpack } from './archive.js'
import { artwork, defaults, initial, isMember, memberKey } from './art.js'

export function same(a, b) {
  return a && b && a.blob === b.blob && a.preset === b.preset &&
    a.design?.theme === b.design?.theme && a.design?.seed === b.design?.seed &&
    a.x === b.x && a.y === b.y && a.zoom === b.zoom
}

// Only committed changes enter history. Keep one copy of a given framing.
export function remember(before, next) {
  const history = [...(next.history || [])]
  const keys = ['user','assistant',...Object.keys(before).filter(isMember)]
  for (const key of keys) {
    const old = before[key] || (defaults[key] && initial(defaults[key]))
    if (!old || same(old, next[key])) continue
    const i = history.findIndex(item => same(item, old))
    if (i >= 0) history.splice(i,1)
    history.unshift(old)
  }
  return {...next, history:history.slice(0,capacity)}
}

export function library($, { current, change, modified, note, run, replace }) {
  const media = artwork()
  let draft, tab = 'favorites', last
  function render() {
    if (!draft) return
    const starred = draft.favorites?.some(item => same(item,current())) || false
    $('favorite').setAttribute('aria-pressed',starred)
    $('favorite').title = t(starred ? '取消收藏' : '收藏当前头像')
    $('favorite').setAttribute('aria-label',$('favorite').title)
    const list = draft[tab] || []
    $('shelf-size').textContent = t('收藏') + ' ' + (draft.favorites?.length || 0) + '  ·  ' + t('历史') + ' ' + (draft.history?.length || 0)
    const shelf = $('shelf')
    $('favorites').setAttribute('aria-pressed',tab === 'favorites')
    $('history').setAttribute('aria-pressed',tab === 'history')
    $('clear-history').hidden = tab !== 'history' || !list.length
    if (!$('library').open) {
      media.release()
      shelf.replaceChildren()
      last = null
      return
    }
    if (last !== list) {
      last = list
      const styles = media.styles(Object.fromEntries(list.map((item,i)=>[memberKey(i),item])))
      shelf.replaceChildren(...list.map((item,i) => {
        const button = document.createElement('button')
        button.style.background = styles[memberKey(i)]
        button.setAttribute('aria-label',t(tab === 'favorites' ? '收藏' : '历史') + ' ' + (i+1))
        button.onclick = () => change(item)
        return button
      }))
    }
    for (const [i,button] of Array.from(shelf.children).entries()) {
      button.setAttribute('aria-pressed',!!same(list[i],current()))
    }
    $('shelf-empty').hidden = !!list.length
    $('shelf-empty').textContent = t(tab === 'favorites' ? '点星星收藏当前头像和裁剪。' : '保存换图后，原头像会留在这里。')
  }
  $('library').ontoggle = render
  for (const key of ['favorites','history']) $(key).onclick = () => { tab = key; render() }
  $('favorite').onclick = () => {
    const item = current()
    const list = draft.favorites || []
    const others = list.filter(it => !same(it,item))
    if (others.length === list.length) {
      if (list.length >= capacity) return note('收藏已满，请先取消一个收藏。',true)
      others.unshift(item)
      tab = 'favorites'
    }
    draft.favorites = others
    modified()
  }
  $('clear-history').onclick = () => { draft.history = []; modified() }
  $('export-pack').onclick = () => {
    try {
      const link = document.createElement('a')
      link.href = URL.createObjectURL(archive(draft,$('with-members').checked))
      link.download = 'avatar-studio.avatar'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href),30000)
    } catch (error) { note(error.message,true) }
  }
  $('import-pack').onclick = () => $('pack-file').click()
  $('pack-file').onchange = e => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file || $('import-pack').disabled) return
    run(async signal => {
      note('正在检查备份…')
      let pair
      try { pair = await unpack(file,signal) }
      catch (error) {
        if (signal.aborted) return
        throw Error(error.name === 'Error' ? error.message : '无法导入，请检查文件格式和版本。')
      }
      if (signal.aborted) return
      // Never import an identity into a different session or discard a local override.
      for (const key of Object.keys(draft).filter(isMember)) if (!pair[key]) pair[key] = draft[key]
      replace(pair)
    })
  }
  return {
    update(next) { draft = next; render() },
    release() {
      draft = last = null
      media.release()
      $('shelf').replaceChildren()
      $('with-members').checked = false
    },
  }
}
