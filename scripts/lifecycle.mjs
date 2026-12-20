import { installSlot } from './slot.mjs'
import assert from 'node:assert/strict'

// A full page reload would mask leaked observers and styles.
// Exercise the shipped bundle with a minimal slot and a real browser DOM.
export async function lifecycle(browser) {
  const page = await browser.newPage()
  await page.setContent(`
    <div data-conversation-session="one">
      <div data-chat-node-key="k" data-chat-flow-kind="user">Original</div>
    </div>
    <div data-conversation-session="two">
      <div data-chat-node-key="k" data-chat-flow-kind="user">Other</div>
    </div>`)
  await installSlot(page)
  const result = await page.evaluate(async () => {
    const root = document.querySelector('[data-conversation-session]')
    const row = root.firstElementChild
    const listeners = new Set()
    const node = { kind: 'user', data: { source: { kind: 'user' } } }
    const nodes = {
      source: () => ({
        getSnapshot: () => node,
        subscribe(fn) {
          listeners.add(fn)
          return () => listeners.delete(fn)
        },
      }),
    }
    const counts = () => [
      document.querySelectorAll('style[data-avatar-studio]').length,
      document.querySelectorAll('[data-av-role]').length,
      document.querySelectorAll('[data-av-activity]').length,
      listeners.size,
    ]
    const history = []
    for (let cycle = 0; cycle < 2; cycle++) {
      const dispose = window.mountSlot(nodes)
      history.push(counts())
      row.removeAttribute('data-chat-node-key')
      await Promise.resolve()
      history.push(counts())
      row.dataset.chatNodeKey = 'k'
      await Promise.resolve()
      history.push(counts())
      node.kind = row.dataset.chatFlowKind = 'turn-trigger'
      node.data.source = { kind: 'agent-message', senderSessionId: 'a' }
      await Promise.resolve()
      const first = row.querySelector('.av-member')
      node.data.source.senderSessionId = 'b'
      listeners.forEach(fn => fn())
      const second = row.querySelector('.av-member')
      if (!second.title.startsWith('同名 · ') || first.dataset.mark === second.dataset.mark || !second.firstElementChild.style.backgroundImage) throw Error('stale relay')
      node.data.source.kind = 'subagent-settled'
      listeners.forEach(fn => fn())
      if (row.querySelector('.av-member') || row.dataset.avRole) throw Error('system notice')
      node.kind = row.dataset.chatFlowKind = node.data.source.kind = 'user'
      await Promise.resolve()
      dispose()
      root.append(row)
      await Promise.resolve()
      history.push(counts())
    }
    return { history, text: row.textContent }
  })
  const cycle = [[1,1,1,1], [1,0,1,0], [1,1,1,1], [0,0,0,0]]
  assert.deepEqual(result, { history: [...cycle, ...cycle], text: 'Original' })
  await page.close()
}

// Nested scroller, abrupt jumps, a sender change while unsubscribed and an
// immediate unmount before the queued layout work has had time to run.
export async function longSession(browser) {
  const page = await browser.newPage()
  await page.setContent('<main data-conversation-session="one" style="height:360px;overflow:auto"></main>')
  await installSlot(page)
  const result = await page.evaluate(async () => {
    const root = document.querySelector('main')
    const active = new Set()
    const relay = { kind: 'agent-message', senderSessionId: 'a' }
    const nodes = {
      source: key => ({
        getSnapshot: () => ({ kind:'turn-trigger', data:{source:relay} }),
        subscribe() {
          if (active.has(key)) throw Error('duplicate listener')
          active.add(key)
          return () => active.delete(key)
        },
      }),
    }
    for (let i=0; i<600; i++) {
      const row = document.createElement('article')
      row.dataset.chatNodeKey = i
      row.dataset.chatFlowKind = 'turn-trigger'
      row.style.height = '64px'
      row.textContent = 'message ' + i
      root.append(row)
    }
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
    async function until(test) {
      for (let i=0; i<60; i++) {
        if (test()) return
        await frame()
      }
      throw Error('Timed out waiting for ' + test)
    }
    const cleanup = window.mountSlot(nodes)
    cleanup()
    await frame()
    await frame()
    if (active.size || root.querySelector('[data-av-role]')) throw Error('late binding after disposal')
    const dispose = window.mountSlot(nodes)
    const end = root.lastElementChild
    root.scrollTop = root.scrollHeight
    await until(() => end.querySelector('.av-member'))
    const before = end.lastElementChild.dataset.mark
    root.scrollTop = 0
    await until(() => !active.has('599') && !end.querySelector('.av-member'))
    relay.senderSessionId = 'b'
    root.scrollTop = root.scrollHeight
    await until(() => end.querySelector('.av-member'))
    const after = end.lastElementChild.dataset.mark
    const bounded = active.size < 150
    dispose()
    await frame()
    return [before !== after, bounded, active.size, root.querySelectorAll('[data-av-role],button').length]
  })
  assert.deepEqual(result, [true, true, 0, 0])
  await page.close()
}
