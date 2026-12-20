import test from 'node:test'
import assert from 'node:assert/strict'
import { activity, sender } from '../src/contract.js'

test('only an explicit human source owns user and steering messages', () => {
  for (const kind of ['user', 'steering']) {
    const node = { kind, data: { source: { kind: 'user' } } }
    assert.deepEqual(sender(node, kind), { role: 'user' })
    assert.equal(sender(node, 'context'), null)
    assert.equal(sender({ kind, data: {} }, kind), null)
    assert.equal(sender({ ...node, visibility: 'hidden' }, kind), null)
  }
})

test('one answer, no duplicate on reasoning, no tool-only or blank replies', () => {
  const kind = 'assistant-step'
  const node = { kind, data: { blocks: [{ kind: 'reasoning' }, { kind: 'tool-call' }] } }
  assert.equal(sender(node, kind), null)
  node.data.blocks.push({ kind: 'text', text: '  ' })
  assert.equal(sender(node, kind), null)
  node.data.blocks.push({ kind: 'text', text: 'OK' })
  assert.equal(sender(node, kind, 'reasoning'), null)
  assert.deepEqual(sender(node, kind, 'response'), { role: 'assistant' })
})

test('same-name agents stay distinct, notices cannot claim a sender', () => {
  for (const kind of ['context', 'turn-trigger']) {
    const relay = (id, type = 'agent-message') => sender({
      kind, data: { source: { kind: type, senderSessionId: id, name: 'researcher' } },
    }, kind)
    for (const id of ['A', 'B']) assert.deepEqual(relay(id), { role: 'agent', id })
    assert.deepEqual(relay(undefined), { role: 'agent' })
    assert.equal(relay('A', 'subagent-settled'), null)
  }
})

test('pending interaction and dispatched tools outrank partial blocks', () => {
  const live = { running: true }
  const chat = { partial: { blocks: [{ kind: 'reasoning' }] } }
  assert.equal(activity(undefined, chat), 'unknown')
  assert.equal(activity(live, {}), 'unknown')
  assert.equal(activity(live, chat), 'thinking')
  chat.partial.blocks.push({ kind: 'text' })
  assert.equal(activity(live, chat), 'writing')
  chat.runningCalls = [{ phase: 'preparing', name: 'web_search' }]
  assert.equal(activity(live, chat), 'writing')
  chat.runningCalls[0].phase = 'start'
  assert.equal(activity(live, chat), 'search')
  chat.runningCalls.push({ phase: 'start', name: 'read' })
  assert.equal(activity(live, chat), 'execute')
  assert.equal(activity({ ...live, pendingInteraction: {} }, chat), 'waiting')
  assert.equal(activity({ running: false }, chat), 'idle')
})
