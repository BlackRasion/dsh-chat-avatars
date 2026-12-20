import { t } from './locale.js'
import { roster, memberStyle, memberKey } from './team.js'
import { name } from '../package.json'
import { activity } from './contract.js'
import { liveBar } from './live.js'
import { attach } from './rows.js'
import { panels } from './panel.js'
import { watch } from './store.js'
import { badge, track } from './status.js'
import { interactions } from './motion.js'
import { applyAppearance } from './art.js'
import { releasePaintings } from './sets.js'
import motion from './motion.css'
import style from './avatar.css'

const slot = 'conversation.session.header.utilities'
const warn = () => console.warn('[Avatar Studio] DSH integration unavailable')

function component(React, Quick, open) {
  function Bridge({ sessionId, useChat, useSessionStatus, useWorkspaces, useSessions }) {
    const spaces = useWorkspaces(s => s.items)
    const projections = useSessions?.(s => s.projectionsBySession)
    const summaries = useSessions?.(s => s.byId)
    const space = React.useMemo(() => {
      const owner = spaces.find(w => w.sessionIds.includes(sessionId))
      if (owner) return { ...owner, members: roster(owner, projections) }
      for (const w of spaces) {
        const members = roster(w, projections)
        if (members.some(m => m.id === sessionId)) return { ...w, members }
      }
      return null
    }, [spaces, projections, sessionId])
    const child = space?.members?.some(m => m.id === sessionId)
    const latest = React.useRef(null)
    latest.current = { ...space, summaries }
    const key = space?.workspaceId
    const active = React.useRef(null)
    const anchor = React.useRef(null)
    const launch = role => open({ ...latest.current, senders: [...(active.current?.rows.senders || [])] }, role)
    const nodes = useChat(chat => chat.nodes)
    const statuses = useSessionStatus(all => all)
    const status = statuses.get(sessionId)
    const state = useChat(chat => activity(status, chat.legacy))
    const turn = useChat(chat => chat.timeline?.turnOrder.at(-1))
    const end = useChat(chat => chat.timeline?.turns.get(turn)?.end)
    const outcome = end?.data.reason.kind
    React.useLayoutEffect(() => {
      const roots = [...document.querySelectorAll('[data-conversation-session]')]
        .filter(element => element.dataset.conversationSession === String(sessionId))
      if (roots.length !== 1 || !nodes?.source) return
      const root = roots[0]
      const edit = space && (role => launch(child && role === 'assistant' ? memberKey(sessionId) : role))
      const rows = attach(root, nodes, edit)
      const button = anchor.current
      const header = button ? badge(button) : () => {}
      const actions = interactions(root, edit, button?.querySelector('.av-portrait'))
      const bar = liveBar(root, actions, button)
      const indicator = track((phase, transient) => {
        header(phase, transient)
        bar.show(phase, transient)
      }, turn => nodes.turnDataSource?.(turn, 'assistant-step').getSnapshot()
        .some(step => step.blocks?.some(block => block.kind === 'text' && block.text?.trim())))
      const resume = () => indicator.resume(Date.now())
      document.addEventListener('resume', resume)
      const release = watch(root, key, (pair, styles) => {
        rows.update(latest.current, pair, styles)
        if (child) styles.assistant = memberStyle(pair, styles, sessionId)
        if (button) {
          applyAppearance(button, pair.appearance)
          button.style.setProperty('--av-assistant', styles.assistant)
        }
        root.toggleAttribute('data-av-child', !!child)
        actions.enable(pair)
        bar.configure(latest.current, pair, styles)
        indicator.enable(pair.status !== false)
      })
      active.current = { root, indicator, rows, actions, bar }
      return () => {
        active.current = null
        document.removeEventListener('resume', resume)
        indicator.enable(false)
        bar.clear()
        actions.dispose()
        release()
        rows.dispose()
        root.removeAttribute('data-av-child')
        root.removeAttribute('data-av-activity')
        root.removeAttribute('data-av-outcome')
      }
    }, [sessionId, nodes, key, child])
    React.useLayoutEffect(() => {
      active.current?.bar.update(space, projections, summaries, statuses)
    }, [sessionId, nodes, key, child, space, projections, summaries, statuses])
    React.useLayoutEffect(() => {
      active.current?.rows.update(space)
    }, [sessionId, nodes, key, space])
    React.useLayoutEffect(() => {
      if (!active.current) return
      const { root, indicator } = active.current
      active.current.actions.observeTurn(turn, status?.running)
      const phase = state === 'unknown' && status?.running ? 'working' : state
      active.current.rows.work(!outcome && (status?.running || state === 'waiting') ? turn : undefined)
      indicator.update(phase, turn, outcome, status?.running, end?.time)
      root.dataset.avActivity = state
      if (state === 'idle' && ['completed', 'error'].includes(outcome)) root.dataset.avOutcome = outcome
      else root.removeAttribute('data-av-outcome')
    }, [sessionId, nodes, key, child, state, turn, outcome, status?.running, end?.time])
    return space ? React.createElement(Quick, { launch, key, anchor }) : null
  }
  return class Boundary extends React.Component {
    static getDerivedStateFromError() { return { failed: true } }
    componentDidCatch() { warn() }
    render() {
      const { useChat, useSessionStatus, sessionId } = this.props
      if (this.state?.failed || !useChat || !useSessionStatus || sessionId == null) return null
      return React.createElement(Bridge, this.props)
    }
  }
}

window.__ModuleLoader__.load({
  id: name,
  factory(require) {
    try {
      const React = require('react')
      const { Quick, Settings, open, close } = panels(React)
      const Bridge = component(React, Quick, open)
      return {
        inject: ['slots'],
        apply(ctx) {
          try {
            ctx.effect(() => {
              const css = document.createElement('style')
              css.dataset.avatarStudio = ''
              css.textContent = style + motion
              document.head.append(css)
              return () => { close(); css.remove(); releasePaintings() }
            })
            ctx.effect(() => ctx.slots.inject(slot, () =>
              ctx.slots.register({ name: slot, id: name, order: 1000 }, Bridge)))
            const section = 'settings.section'
            ctx.effect(() => ctx.slots.inject(section, () => ctx.slots.register({
              name: section, id: name, order: 60, label: () => t('头像工坊'),
            }, Settings)))
          } catch { warn() }
        },
      }
    } catch {
      warn()
      return { inject: [], apply() {} }
    }
  },
})
