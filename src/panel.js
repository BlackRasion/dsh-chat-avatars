import { t } from './locale.js'
import { roster } from './team.js'
import { mount } from './editor.js'

export function panels(React) {
  // Only the settings section may resume an edit. A dismissed quick editor
  // never supplies or consumes a draft. Keep at most one per plugin instance.
  const session = {}
  const h = React.createElement
  function Editor({ spaces, close }) {
    const ref = React.useRef(null)
    const key = JSON.stringify(spaces.map(w => [w.workspaceId, w.title, w.path]))
    const latest = React.useRef(spaces)
    latest.current = spaces
    React.useLayoutEffect(() => mount(ref.current, spaces, close, 'user', () => latest.current, session), [key])
    return h('div', { ref, style: { width: '100%', maxWidth: 840, margin: 'auto' } })
  }

  function Settings({ useWorkspaces, useSessions }) {
    const spaces = useWorkspaces(s => s.items)
    const projections = useSessions?.(s => s.projectionsBySession)
    const summaries = useSessions?.(s => s.byId)
    return h(Editor, { spaces: spaces.map(w => ({ ...w, summaries, members: roster(w, projections) })) })
  }

  // Header seats can remount when a new session receives its generated title.
  // Scope the modal to the plugin so that a remount cannot discard an edit.
  let dismiss
  function open(space, role = 'user') {
    if (dismiss) return
    const dialog = document.createElement('dialog')
    dialog.className = 'av-dialog'
    dialog.setAttribute('aria-label', t('头像工坊'))
    const container = document.createElement('div')
    dialog.append(container)
    const dispose = mount(container, [space], () => dialog.close(), role)
    dismiss = () => {
      dialog.onclose = null
      dispose()
      dialog.remove()
      dismiss = null
    }
    dialog.onclose = dismiss
    document.body.append(dialog)
    dialog.showModal()
  }

  function Quick({ launch, anchor }) {
    return h('button', {
      type: 'button', className: 'av-launch', title: t('头像工坊'), 'aria-label': t('头像工坊'),
      ref: anchor, onClick: () => launch(),
    })
  }
  return { Quick, Settings, open, close() {
    session.closed = true
    session.pending = null
    dismiss?.()
  } }
}
