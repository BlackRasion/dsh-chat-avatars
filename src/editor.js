import { library, remember } from './library.js'
import { t, isEnglish, translateTemplate } from './locale.js'
import { gallery } from './gallery.js'
import { defaultSet, sets } from './sets.js'
import { teamView } from './team-view.js'
import { isMember, automatic, memberKey, directory } from './team.js'
import { stage } from './stage.js'
import motion from './motion.css'
import logo from '../icon.svg'
import markup from './editor.html'
import style from './editor.css'
import playground from './playground.css'
import { appearance, applyAppearance, zoomAt, workspaceDefaults, avatar, artwork, background, defaults, initial, size } from './art.js'
import { limits, loop, movie, output, photo, validate } from './media.js'
import { read, save, RevisionConflict } from './store.js'

const clamp = (n, max = 100) => Math.min(max, Math.max(0, n))

export function mount(host, spaces, close, role = 'user', getSpaces = () => spaces, session) {
  const root = host.shadowRoot || host.attachShadow({ mode: 'open' })
  root.innerHTML = '<style>' + style + motion + playground + '</style>' + markup
  root.querySelector('.logo').src = logo
  translateTemplate(root)
  const $ = id => root.getElementById(id)
  const all = selector => root.querySelectorAll(selector)
  const crop = $('crop')
  const video = root.querySelector('video')
  const picker = $('workspace')
  picker.hidden = spaces.length < 2
  const roles = all('nav button')
  const images = artwork()
  let record, draft, clip, drag
  let busy = false
  let dirty = false
  let stale = false
  let job = new AbortController()
  const space = () => getSpaces().find(w => String(w.workspaceId) === picker.value)
  const memberId = () => role.slice(memberKey('').length)
  const current = () => clip || avatar(draft, role) || automatic(draft.team, memberId())
  const team = teamView($, key => {
    if ((draft.team || defaultSet) === key) return
    draft.team = key
    draft.teamLead = sets[key].lead != null
    modified()
  }, key => {
    role = key
    navigate('personal')
  })
  $('team-lead').onchange = event => {
    draft.teamLead = event.target.checked
    modified()
  }
  let importing = false
  const shelf = library($, { current, change, modified, run,
    note: (...args) => note(...args),
    replace(pair) {
      const known = new Set([...directory(space(),draft).ids, ...(space()?.senders || [])])
      for (const key of Object.keys(pair).filter(isMember)) {
        if (!known.has(key.slice(memberKey('').length))) delete pair[key]
      }
      draft = workspaceDefaults(pair)
      importing = true
      role = 'user'
      modified()
      note('已导入预览 · 保存后生效')
    },
  })
  const galleryView = gallery($, change)
  const sections = all('#sections button')
  function navigate(id) {
    team.stop()
    preview.stop()
    if (id !== 'personal' && isMember(role)) role = 'user'
    for (const tab of sections) {
      const selected = tab.id === id
      tab.setAttribute('aria-pressed', selected)
      $(tab.getAttribute('aria-controls')).hidden = !selected
    }
    render()
    if (host.closest('dialog')) host.closest('dialog').scrollTop = 0
  }
  for (const tab of sections) tab.onclick = () => {
    if (tab.id === 'personal' && isMember(role)) role = 'user'
    navigate(tab.id)
  }
  $('discover').onclick = () => { navigate('teams'); $('teams').focus() }
  $('try-five').onclick = () => {
    navigate('pages')
    const five = root.querySelector('[data-kind=five]')
    five.focus({preventScroll:true})
    $('scene').scrollIntoView({block:'nearest', behavior:'instant'})
    // Navigation may scroll a narrow editor. Let that scroll settle before
    // starting the gesture, since scrolling intentionally cancels motion.
    requestAnimationFrame(() => {
      if (five.isConnected && root.activeElement === five) five.click()
    })
  }
  const note = (message, error = false) => {
    $('status').textContent = t(message)
    $('status').dataset.error = error
  }

  const preview = stage(root, flags => {
    Object.assign(draft, flags)
    dirty = true
    note('预览中 · 尚未保存')
    controls()
  })

  for (const space of spaces) {
    const option = new Option(space.title || space.path, space.workspaceId)
    option.title = space.path || space.title
    picker.add(option)
  }
  if (session?.pending && spaces.length) {
    const index = spaces.findIndex(w => String(w.workspaceId) === session.pending.key)
    if (index >= 0) picker.selectedIndex = index
    else session.pending = null
  }
  $('budget').textContent = isEnglish() ? `Image ≤ ${limits.imageMB} MB · Video ≤ ${limits.videoMB} MB · Up to ${limits.clip}s` : `图片 ≤ ${limits.imageMB} MB · 视频 ≤ ${limits.videoMB} MB，截取 ${limits.clip} 秒内`
  $('theme').onclick = () => {
    const dark = getComputedStyle(host).colorScheme === 'dark'
    host.style.colorScheme = dark ? 'light' : 'dark'
  }
  if (close) {
    $('close').hidden = false
    const dialog = host.closest('dialog')
    const prompt = $('discard')
    const requestClose = () => {
      if (!dirty && !clip && !busy) return close()
      prompt.returnValue = 'keep'
      prompt.showModal()
    }
    $('close').onclick = requestClose
    if (dialog) {
      dialog.oncancel = event => {
        event.preventDefault()
        requestClose()
      }
      // Native light dismiss ignores drags starting in the editor. Older
      // engines need both ends of the same primary click on the backdrop.
      if ('closedBy' in dialog) dialog.closedBy = 'any'
      else {
        const outside = e => {
          const r = dialog.getBoundingClientRect()
          return e.target === dialog && (e.clientX < r.left || e.clientX >= r.right ||
            e.clientY < r.top || e.clientY >= r.bottom)
        }
        let down
        dialog.onpointerdown = e => { down = e.isPrimary && e.button === 0 && outside(e) }
        dialog.onclick = e => {
          if (down && outside(e)) requestClose()
          down = false
        }
      }
    }
    prompt.onclose = () => {
      if (prompt.returnValue === 'discard') close()
    }
  }

  function controls() {
    const locked = busy || !draft
    for (const tab of [...sections, $('discover'), $('try-five'), $('collection')]) tab.disabled = locked || !!clip
    $('team-view').inert = locked
    $('play-view').inert = locked
    $('library').inert = locked || !!clip
    $('favorite').disabled = locked || !!clip
    $('import-pack').disabled = dirty || stale
    picker.disabled = locked || dirty || !!clip || picker.hidden
    for (const button of all('nav button,#gallery button,#reset')) button.disabled = locked || !!clip
    for (const button of all('.zoom button,input:not(#play-view input),#upload,#convert')) button.disabled = locked
    $('upload').hidden = !!clip
    $('trim').hidden = !clip
    if (!clip) $('convert').textContent = t('生成循环')
    const retry = !draft && spaces.length > 0
    $('status').toggleAttribute('data-dirty', dirty)
    $('save').disabled = locked || !dirty || !!clip || stale
    $('undo').disabled = busy || !!clip || !(retry || stale || dirty || record?.previous)
    $('undo').title = t(retry ? '重试读取' : stale ? (dirty ? '放弃并刷新' : '刷新设置')
      : dirty ? '放弃修改' : '撤销保存')
    $('undo').textContent = retry || stale ? $('undo').title : t('撤销')
  }

  for (const [name, spec] of Object.entries(appearance)) {
    const field = $(name)
    field.min = spec.min
    field.max = spec.max
    field.oninput = () => {
      draft.appearance[name] = +field.value
      dirty = true
      if (!clip) note('预览中 · 尚未保存')
      render()
    }
  }

  function render() {
    applyAppearance(host, draft.appearance)
    for (const [name, spec] of Object.entries(appearance)) {
      const field = $(name)
      field.value = draft.appearance[name] ?? spec.value
      field.nextElementSibling.textContent = field.value + spec.unit
    }
    const styles = images.styles(draft)
    const member = isMember(role)
    const listing = !$('team-view').hidden
    $('discover').hidden = member || record.revision > 0
    $('member-heading').hidden = !member
    root.querySelector('nav').hidden = member
    $('appearance').hidden = member
    $('try-five').hidden = member || draft.interact === false
    $('reset').textContent = t(member ? '恢复跟随套装' : '恢复默认图')
    if (member) {
      const members = directory(space(), draft)
      const name = document.createElement('bdi')
      name.textContent = members.name(memberId())
      $('member-heading').replaceChildren(name, ' · ' + members.code(memberId()))
      styles.assistant = styles[role] || background(current())
    }
    if (listing) team.update(space(), draft, styles)
    preview.update(draft, styles)
    for (const icon of all('[data-face]')) icon.style.background = styles[icon.dataset.face]
    for (const button of roles) button.setAttribute('aria-pressed', button.dataset.role === role)
    const item = current()
    shelf.update(draft)
    galleryView(picker.value + ':' + role, item, draft.team)
    crop.style.background = clip ? 'black' : styles[role] || styles.assistant
    video.hidden = !clip
    if (clip) {
      const [w, h] = size(item)
      Object.assign(video.style, {
        width: w * 100 + '%', height: h * 100 + '%',
        left: item.x * (1 - w) + '%', top: item.y * (1 - h) + '%',
      })
    }
    if (!clip) $('hint').textContent = item.zoom === 1 && item.ratio === 1
      ? t('滚轮放大后可拖动 · 支持拖入图片或视频') : defaultHint
    $('scale').textContent = Math.round(item.zoom * 100) + '%'
    $('zoom').value = item.zoom
    controls()
  }

  function modified() {
    dirty = true
    note('预览中 · 尚未保存')
    render()
  }

  function assign(item) {
    if (role === 'assistant') draft.teamLead = false
    draft[role] = item
  }

  function change(item) {
    if (busy || !draft) return
    if (clip) {
      clip = item
      return render()
    }
    assign(item)
    modified()
  }

  function restore(value, message) {
    importing = false
    stale = false
    record = value
    draft = { ...record.current, appearance: { ...record.current.appearance } }
    for (const [name, preset] of Object.entries(defaults)) draft[name] = record.current[name] || initial(preset)
    dirty = false
    note(message)
    render()
  }

  async function run(task) {
    if (busy) return
    busy = true
    controls()
    const signal = job.signal
    try { await task(signal) }
    catch (error) {
      if (!signal.aborted) {
        if (video.hasAttribute('src')) stopVideo()
        if (error instanceof RevisionConflict) stale = true
        const message = !draft ? '无法读取头像，请检查浏览器存储权限后重试。'
          : error.name === 'QuotaExceededError' ? '存储空间不足。草稿已保留，释放空间后可重试。'
          : error instanceof DOMException ? '浏览器存储不可用，修改未保存。' : error.message
        note(message, true)
      }
    } finally {
      busy = false
      controls()
    }
  }

  function load() {
    return run(async signal => {
      const pending = session?.pending
      // A save started just before navigation can still finish after unmount.
      if (pending?.saving) await pending.saving.catch(() => {})
      if (signal.aborted) return
      const result = await read(picker.value)
      if (signal.aborted) return
      if (!pending || session.pending !== pending || pending.key !== picker.value) {
        return restore(result, '当前工作区')
      }
      session.pending = null
      record = { ...result, revision: pending.revision }
      draft = pending.draft
      role = pending.role
      dirty = true
      importing = pending.importing
      stale = pending.revision !== result.revision
      navigate(pending.tab)
      note(stale ? '其他窗口已更新。请刷新后再编辑。' : '已恢复草稿 · 尚未保存', stale)
    })
  }
  picker.onchange = () => {
    if (isMember(role)) role = 'user'
    $('members').replaceChildren()
    for (const el of all('#missions .av-image')) el.removeAttribute('style')
    for (const card of all('#missions details')) card.open = false
    team.stop()
    preview.stop()
    $('scene').style.removeProperty('--av-assistant')
    $('scene').style.removeProperty('--av-user')
    draft = record = null
    shelf.release()
    images.release()
    for (const el of all('[data-face],#crop')) el.style.background = ''
    load()
  }
  let saving
  function commit(pair) {
    run(async signal => {
      saving = save(picker.value, record.revision, pair)
      try {
        const result = await saving
        if (session?.pending?.saving === saving) session.pending = null
        if (!signal.aborted) restore(result, pair ? '已保存到当前工作区' : '已撤销上次保存')
      } finally { saving = null }
    })
  }
  $('save').onclick = () => commit(importing ? draft : remember(record.current, draft))
  $('undo').onclick = () => {
    if (stale || !draft) return load()
    if (dirty) restore(record, '已放弃修改')
    else commit()
  }
  $('reset').onclick = () => {
    if (!isMember(role)) return change(initial(defaults[role]))
    delete draft[role]
    modified()
  }
  for (const button of roles) button.onclick = () => {
    role = button.dataset.role
    if (dirty) note('预览中 · 尚未保存')
    render()
  }

  function zoom(n, x, y) {
    const next = zoomAt(current(), n, x, y)
    if (next !== current()) change(next)
  }
  crop.addEventListener('wheel', e => {
    if (busy || !draft || e.ctrlKey || e.metaKey || !e.deltaY) return
    e.preventDefault()
    e.stopPropagation()
    const rect = crop.getBoundingClientRect()
    const pixels = e.deltaY * [1, 16, rect.height][e.deltaMode]
    const delta = Math.sign(pixels) * Math.min(0.25, Math.max(0.01, Math.abs(pixels) / 1000))
    zoom(current().zoom * Math.exp(-delta), (e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height)
    if (drag) drag = { item: current(), x: e.clientX, y: e.clientY }
  }, { passive: false })
  $('zoom').oninput = e => zoom(+e.target.value)
  $('minus').onclick = () => zoom(current().zoom - 0.1)
  $('plus').onclick = () => zoom(current().zoom + 0.1)
  $('center').onclick = () => change({ ...current(), zoom: 1, x: 50, y: 50 })
  function move(item, dx, dy) {
    const [w, h] = size(item)
    if (w === 1 && h === 1) return
    const offset = (value, delta, factor) => factor > 1
      ? clamp(value - delta * 100 / (crop.clientWidth * (factor - 1))) : value
    change({ ...item, x: offset(item.x, dx, w), y: offset(item.y, dy, h) })
  }
  crop.onpointerdown = e => {
    if (!draft || busy || !e.isPrimary || e.button !== 0) return
    crop.setPointerCapture(e.pointerId)
    drag = { item: current(), x: e.clientX, y: e.clientY }
  }
  crop.onpointermove = e => {
    if (drag && e.isPrimary) move(drag.item, e.clientX - drag.x, e.clientY - drag.y)
  }
  crop.onlostpointercapture = () => { drag = null }
  crop.onkeydown = e => {
    const d = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] }[e.key]
    if (!d || !draft || busy) return
    e.preventDefault()
    move(current(), ...d)
  }

  function trim() {
    const length = $('length')
    const start = $('start')
    start.max = Math.max(0, video.duration - +length.value)
    for (const field of [start, length]) field.nextElementSibling.textContent = (+field.value).toFixed(2) + 's'
    const { side } = output(+length.value)
    $('hint').textContent = isEnglish() ? `Loop · ${side} × ${side} · ${limits.fps} fps · Muted` : `循环预览 · ${side} × ${side} · ${limits.fps} 帧/秒 · 无声`
    video.currentTime = +start.value
    video.play().catch(() => {
      if (clip && !busy) note('请调整选段后重试播放。', true)
    })
  }
  $('start').oninput = $('length').oninput = trim
  video.ontimeupdate = () => {
    if (clip && !busy && video.currentTime >= +$('start').value + +$('length').value) trim()
  }
  video.onended = () => { if (clip && !busy) trim() }
  const defaultHint = $('hint').textContent
  function stopVideo() {
    $('hint').textContent = defaultHint
    clip = null
    job.abort()
    job = new AbortController()
    if (draft) render()
  }
  $('cancel').onclick = () => {
    stopVideo()
    note('已取消视频')
  }
  $('convert').onclick = () => run(async signal => {
    const item = await loop(video, clip, +$('start').value, +$('length').value, signal,
      ratio => {
        if (!signal.aborted) $('convert').textContent = t('生成中') + ' ' + Math.round(ratio * 100) + '%'
      })
    if (signal.aborted) return
    stopVideo()
    assign(item)
    dirty = true
    note('循环已生成 · 尚未保存')
    render()
  })

  function upload(file) {
    if (!file || busy || !draft || clip) return
    run(async signal => {
      note('正在读取素材…')
      if (validate(file)) {
        clip = await movie(video, file, signal)
        if (signal.aborted) return
        $('length').max = Math.min(limits.clip, video.duration)
        $('length').value = $('length').max
        $('start').value = 0
        trim()
        note('选好片段后生成循环')
      } else {
        const item = await photo(file, signal)
        if (signal.aborted) return
        assign(item)
        dirty = true
        note('预览中 · 尚未保存')
      }
      render()
    })
  }
  $('upload').onclick = () => $('file').click()
  $('file').onchange = e => {
    upload(e.target.files[0])
    e.target.value = ''
  }
  const board = $('board')
  board.ondragover = e => { e.preventDefault(); board.classList.add('over') }
  board.ondragleave = () => board.classList.remove('over')
  board.ondrop = e => {
    e.preventDefault()
    e.stopPropagation()
    board.classList.remove('over')
    upload(e.dataTransfer.files[0])
  }
  if (spaces.length) load()
  else {
    controls()
    note('请先打开一个工作区。')
  }
  return () => {
    if (session && !session.closed && dirty && draft) {
      session.pending = {
        key: picker.value, revision: record.revision, role, draft, saving, importing,
        tab: root.querySelector('#sections [aria-pressed=true]').id,
      }
    }
    job.abort()
    shelf.release()
    images.release()
    team.dispose()
    preview.dispose()
    root.replaceChildren()
  }
}
