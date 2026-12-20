import { interactions, memberFace, directPat } from './motion.js'
import { badge } from './status.js'
import { t } from './locale.js'
import { defaultSet, sets, portrait } from './sets.js'
import { recentMembers, directory, memberKey, memberStyle } from './team.js'

export function sampleTeam() {
  return ['研究员','设计师','研究员','工程师','审校员','翻译'].map((name,i) =>
    ({ name: t(name), id: 'sample-' + [0,1,10,3,15,23][i] }))
}

const missions = [
  ['search', '查找观星地点', '灯塔北侧的沙滩避开了镇上的灯光。'],
  ['execute', '设计星图', '星图画好了，沿着北斗七星就能找到北极星。'],
  ['thinking', '整理装备清单', '带上红光手电、薄毯和防潮垫。'],
]

function icon(style) {
  const image = document.createElement('i')
  image.style.background = style
  return image
}

function previewRows(container) {
  const sample = sampleTeam()
  const cast = directory({ members: sample }, {})
  return missions.map(([phase, task, reply], index) => {
    const { id } = sample[index]
    const row = document.createElement('div')
    row.innerHTML = `<div></div>
      <strong></strong><small></small>
      <details><summary><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m2 11 19-9-4 20-6-7-9-4Zm9 4L21 2"/></svg></summary>
        <div></div></details>`
    const [header, name, job, card] = row.children
    const worker = memberFace(id)
    const show = badge(header, worker)
    const face = memberFace(id)
    face.classList.add('av-member', 'av-sample')
    cast.decorate(face, id)
    row.insertBefore(face, name)
    for (const button of [worker, face]) {
      button.title = cast.label(id)
      button.setAttribute('aria-label', t('头像操作') + ' · ' + button.title)
    }
    const code = document.createElement('small')
    code.textContent = cast.code(id)
    code.hidden = !cast.ambiguous(id)
    name.append(cast.name(id), code)
    job.textContent = t(task)
    card.firstElementChild.append(t('收到任务消息'))
    card.lastElementChild.textContent = cast.name(id) + ' · ' + t(reply)
    container.append(row)
    return { id, worker, face, show, phase }
  })
}

export function teamView($, select, edit) {
  const cards = new Map()
  const scene = $('collab')
  const actions = interactions(scene, null, scene.querySelector('[data-face=assistant]'))
  const previews = previewRows($('missions'))
  for (const tab of ['working', 'reports']) {
    $(tab).onclick = () => {
      actions.stop()
      const working = tab === 'working'
      $('working').setAttribute('aria-pressed', working)
      $('reports').setAttribute('aria-pressed', !working)
      $('missions').classList.toggle('inbox', !working)
      $('context').textContent = t(working ? '模拟预览 · 并排展示三个子会话的标题栏状态。'
        : '模拟预览 · 同名成员显示短码，点头像查看身份。')
    }
  }
  $('working').click()
  for (const [key, set] of Object.entries(sets)) {
    const button = document.createElement('button')
    const group = document.createElement('span')
    for (const n of set.samples) group.append(icon('url("' + portrait(key, n) + '") center/cover'))
    button.append(group, t(set.title))
    button.onclick = () => select(key)
    button.dataset.set = key
    cards.set(key, button)
    $('packs').append(button)
  }

  let workspace
  const emptyHint = $('empty').textContent
  function update(space, draft, styles) {
    const theme = draft.team || defaultSet
    for (const [key, button] of cards) button.setAttribute('aria-pressed', key === theme)
    const set = sets[theme]
    const lead = $('team-lead')
    lead.parentElement.hidden = set?.lead == null
    if (set?.lead != null) {
      lead.checked = !!draft.teamLead
      lead.nextElementSibling.textContent = t('主 AI 使用套装头像') + ' · ' + t(set.names[set.lead])
    }
    const members = directory(space, draft)
    actions.stop()
    const enabled = draft.interact !== false
    actions.enable(draft)
    $('try-team').textContent = t(!enabled ? '已关闭头像互动。' : directPat(draft)
      ? '按住头像蓄力，松手回弹。右键或 Enter 打开菜单，空格键也能按压。'
      : '点头像试试拍拍头、接力和交接。')
    for (const {id, worker, face, show, phase} of previews) {
      show(draft.status === false ? 'idle' : phase)
      const style = memberStyle(draft, space.sample ? styles : {}, id)
      for (const button of [worker, face]) {
        button.disabled = !enabled
        button.firstElementChild.style.background = style
      }
    }
    $('roster-title').textContent = t(space.sample ? '示例成员' : '工作区成员')
    const ids = recentMembers(space, members.ids)
    $('member-count').textContent = ids.length
    const large = ids.length > 8
    const roster = $('roster')
    const filter = $('member-filter')
    if (workspace !== space.workspaceId) {
      workspace = space.workspaceId
      filter.value = ''
      roster.open = !large
    }
    $('filter-row').hidden = !large
    function list() {
      const query = large ? filter.value.trim().toLowerCase() : ''
      const container = $('members')
      container.replaceChildren()
      if (!roster.open) return
      for (const id of ids) {
        if (query && !members.label(id).toLowerCase().includes(query)) continue
        const key = memberKey(id)
        const button = document.createElement('button')
        const name = document.createElement('span')
        button.title = members.label(id)
        name.textContent = members.name(id)
        const code = document.createElement('b')
        code.textContent = members.code(id)
        code.hidden = !members.ambiguous(id) && !query
        const status = document.createElement('small')
        status.textContent = t(draft[key] ? '已自定义' : '跟随套装')
        button.append(icon(memberStyle(draft, styles, id)), name, code, status)
        button.onclick = () => edit(key)
        container.append(button)
      }
      $('empty').hidden = !!container.childElementCount
      $('empty').textContent = query ? t('没有匹配的成员') : emptyHint
    }
    roster.ontoggle = filter.oninput = list
    list()
  }
  return { update, stop: actions.stop, dispose: actions.dispose }
}
