import { liveBar } from '../src/live.js'
import { applyAppearance, artwork, workspaceDefaults } from '../src/art.js'
import { attach } from '../src/rows.js'
import { interactions, directPat } from '../src/motion.js'
import { sampleTeam } from '../src/team-view.js'
import style from '../src/avatar.css'
import motion from '../src/motion.css'

document.head.appendChild(document.createElement('style')).textContent = style + motion
const root = document.querySelector('main')
const members = sampleTeam().slice(0,4).map((entry,i) => ({
  ...entry, name: ['时政','科技','财经','文化'][i],
}))
const space = { members }
const settings = location.hash === '#forest' ? { team:'forest' } : workspaceDefaults({})
const styles = artwork().styles(settings)
const rows = attach(root, {
  source: key => ({
    subscribe: () => () => {},
    getSnapshot: () => key.startsWith('report') ?
      {kind:'context',data:{source:{kind:'agent-message',senderSessionId:key==='report1'?'金融':members[0].id}}}
      : key === 'question'
      ? {kind:'user',data:{source:{kind:'user'}}}
      : {kind:'assistant-step',data:{blocks:[{kind:'text',text:key}]}},
  }),
}, true)
rows.update(space, settings, styles)
const actions = interactions(root)
const live = liveBar(root, actions)
applyAppearance(root, { diameter:48, agent:32 })
for (const role of ['user','assistant']) root.style.setProperty('--av-' + role, styles[role])
const projections = { parent:{values:{subagentCatalog:members}} }
document.querySelector('#pat').checked = directPat(settings)
for (const field of document.querySelectorAll('input')) {
  field.onchange = () => {
    settings[field.id] = field.checked
    actions.enable(settings)
  }
}
let pending
function scene(step) {
  clearTimeout(pending)
  actions.stop()
  members.splice(4)
  if (step === 3 || step === 4) {
    for (const name of ['能源','交通','教育','医疗','气象','体育','金融','审校'].slice(0,step === 3 ? 4 : 8)) members.push({name,id:name})
  }
  const statuses = new Map()
  const summaries = {}
  members.forEach(({id}, i) => {
    statuses.set(id,{running:step===4 || step===3 || step===1 || (step===2 && i!==1)})
    if (step === 4 && i===10) statuses.set(id,{pendingInteraction:{}})
    summaries[id] = {projectionValues:{subagentTiming:{lastTurnCompleted:true}}}
  })
  if (step === 5 || step === 0) live.clear()
  if (step === 2) {
    const id = members[1].id
    // Replay from a running team even if the previous example already finished.
    live.configure(space, settings, styles)
    live.update(space, projections, {}, new Map(members.map(member => [member.id, {running:true}])))
    summaries[id] = { running:false }
    pending = setTimeout(() => {
      summaries[id].projectionValues = {subagentTiming:{lastTurnCompleted:true, lastTurnEndedAt:Date.now()}}
      live.update(space, projections, summaries, statuses)
    }, 420)
  }
  actions.enable(settings)
  document.querySelector('#reports').replaceChildren()
  if (step === 4) {
    for (const [i,text] of ['时政 · 已核对第一批资料。','金融 · 正在等待确认。','时政 · 第二份摘要已发回。'].entries()) {
      const el = document.createElement('div')
      el.dataset.chatNodeKey = 'report'+i
      el.dataset.chatFlowKind = 'context'
      el.textContent = text
      document.querySelector('#reports').append(el)
    }
  }
  rows.update(space,settings,styles)
  rows.work(step === 0 ? 1 : undefined)
  live.update(space, projections, summaries, statuses)
  live.configure(space, settings, styles)
  live.show(['thinking','execute','writing','execute','execute','writing'][step])
  if (step === 5) pending = setTimeout(() => live.show('completed', true), 65)
  document.querySelector('#answer').hidden = step !== 5
  document.querySelector('#dispatch').hidden = step === 0
  document.querySelectorAll('nav button').forEach((el,i) => el.setAttribute('aria-pressed', i===step))
}
document.querySelectorAll('nav button').forEach((el,i) => el.onclick = () => scene(i))
scene(location.hash === '#identity' ? 4 : 1)
