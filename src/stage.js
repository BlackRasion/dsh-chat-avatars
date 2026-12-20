import { soundEnabled } from './sound.js'
import { actionIcon } from './options.js'
import { t } from './locale.js'
import { badge, states } from './status.js'
import { face, interactions, directPat } from './motion.js'

export function stage(root, changed) {
  const $ = id => root.getElementById(id)
  const scene = $('scene')
  const user = face('user')
  const assistant = face('assistant')
  $('from-me').append(user)
  $('from-ai').prepend(assistant)
  const actions = interactions(scene)
  const show = badge($('indicator'))
  const toggles = [$('status-on'), $('actions-on')]
  const pat = root.querySelector('input[value="pat"]')
  const menu = root.querySelector('input[value="menu"]')
  const pair = $('pair-pat')
  const sound = $('sound-on')
  const patSound = $('pat-sound')
  const actionSound = $('action-sound')
  const handoffSound = $('handoff-sound')
  const relay = $('auto-relay')
  const live = $('live-on')
  const hint = $('guide').textContent
  const stateHint = $('state-hint').textContent
  let selected = 'thinking'
  function select(name) {
    selected = name
    show(toggles[0].checked ? name : 'idle')
    for (const button of $('states').children) {
      button.setAttribute('aria-pressed', button.dataset.name === name)
    }
  }
  for (const [name, [label]] of Object.entries({ idle: ['闲置'], ...states })) {
    const button = document.createElement('button')
    const path = states[name]?.[1] || 'M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0'
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`
    button.append(t(label))
    button.dataset.name = name
    button.onclick = () => select(name)
    $('states').append(button)
  }
  for (const button of $('acts').children) {
    button.insertAdjacentHTML('afterbegin', actionIcon(button.dataset.kind))
    button.onclick = () => button.dataset.kind === 'stop' ? actions.stop() : actions.play(button.dataset.kind, user)
  }
  const settings = () => ({
    status: toggles[0].checked, interact: toggles[1].checked, pat: pat.checked,
    patSound: patSound.checked, actionSound: actionSound.checked, handoffSound: handoffSound.checked,
    pairPat: pair.checked, sound: sound.checked, autoRelay: relay.checked, liveBar: live.checked,
  })
  function toggle() {
    const [status, interact] = toggles.map(el => el.checked)
    actions.enable(settings())
    pair.parentElement.hidden = !pat.checked
    pair.disabled = !interact
    sound.disabled = !interact
    $('sound-groups').disabled = !interact || !sound.checked
    $('sound-groups').hidden = !sound.checked
    $('sound-hint').hidden = sound.checked || !interact
    $('click-mode').disabled = !interact
    relay.disabled = !interact
    handoffSound.disabled = !relay.checked
    live.disabled = !status
    $('state-hint').textContent = !status ? t('工作状态已关闭，仍可使用聊天头像。')
      : live.checked ? stateHint : t('关闭协作栏后，仍可在标题栏查看工作状态。')
    const patHint = pair.checked
      ? '长按头像或空格键，等对方蹲下再松手，一起弹起。右键或 Enter 打开菜单。'
      : '按住头像蓄力，松手回弹。右键或 Enter 打开菜单，空格键也能按压。'
    $('guide').textContent = t(!interact ? '已关闭头像互动。' : pat.checked ? patHint : hint)
    $('states').disabled = !status
    $('acts').disabled = !interact
    user.disabled = assistant.disabled = !interact
    if ($('play-view').hidden) show('idle')
    else select(selected)
  }
  for (const box of [...toggles, menu, pat, pair, live, relay, sound, patSound, actionSound, handoffSound]) box.onchange = () => {
    toggle()
    changed(settings())
  }
  return {
    update(draft, styles) {
      scene.style.setProperty('--av-assistant', styles.assistant)
      scene.style.setProperty('--av-user', styles.user)
      pair.checked = draft.pairPat !== false
      sound.checked = soundEnabled(draft)
      patSound.checked = draft.patSound !== false
      actionSound.checked = draft.actionSound !== false
      handoffSound.checked = draft.handoffSound === true
      relay.checked = draft.autoRelay !== false
      live.checked = draft.liveBar !== false
      pat.checked = directPat(draft)
      menu.checked = !pat.checked
      toggles[0].checked = draft.status !== false
      toggles[1].checked = draft.interact !== false
      toggle()
    },
    stop: actions.stop,
    dispose: actions.dispose,
  }
}
