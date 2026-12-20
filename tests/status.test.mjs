import test from 'node:test'
import assert from 'node:assert/strict'
import { track } from '../src/status.js'

test('completed turns show once, never on reload or when re-enabling', () => {
  const events = []
  const tracker = track((name, transient) => events.push([name, transient]))
  tracker.update('idle', 1, 'completed', false)
  tracker.enable(true)
  tracker.update('thinking', 2, undefined, true)
  tracker.update('writing', 2, undefined, true)
  tracker.update('idle', 2, undefined, false)
  tracker.update('idle', 2, 'completed', false)
  tracker.update('idle', 2, 'completed', false)
  tracker.enable(false)
  tracker.enable(true)
  assert.deepEqual(events.filter(([, flash]) => flash), [['completed', true]])
  assert.equal(events.at(-1)[0], 'idle')
})

test('a different turn cannot claim success, errors persist and disabled states stay quiet', () => {
  const events = []
  const tracker = track(name => events.push(name))
  tracker.enable(true)
  tracker.update('search', 4, undefined, true)
  tracker.update('idle', 5, 'completed', false)
  tracker.update('execute', 6, undefined, true)
  tracker.update('waiting', 6, undefined, true)
  tracker.update('idle', 6, 'error', false)
  assert.equal(events.at(-1), 'error')
  tracker.enable(false)
  tracker.update('thinking', 7, undefined, true)
  assert.deepEqual(events, ['idle', 'search', 'idle', 'execute', 'waiting', 'error', 'idle'])
})

test('a live outcome arriving before running=false still stamps exactly once', () => {
  const events = []
  const tracker = track((name, transient) => { if (transient) events.push(name) })
  tracker.enable(true)
  tracker.update('writing', 7, undefined, true)
  tracker.update('working', 7, 'completed', true)
  assert.deepEqual(events, [])
  tracker.update('idle', 7, 'completed', false)
  tracker.update('idle', 7, 'completed', false)
  assert.deepEqual(events, ['completed'])
})

test('only a fresh turn with committed text can fill a missed writing phase', () => {
  const events = []
  const tracker = track(name => events.push(name), turn => turn === 2)
  tracker.enable(true)
  tracker.update('idle', 1, 'completed', false)
  tracker.update('thinking', 2, undefined, true)
  tracker.update('idle', 2, 'completed', false)
  tracker.update('execute', 3, undefined, true)
  tracker.update('idle', 3, 'completed', false)
  assert.deepEqual(events, ['idle','idle','thinking','writing','completed','execute','completed'])
})

test('a frozen tab skips old success but still notifies when work ends after resume', () => {
  const events = []
  const tracker = track((name, transient) => events.push([name, !!transient]), () => true)
  tracker.enable(true)
  tracker.update('thinking', 1, undefined, true)
  tracker.resume(1000)
  tracker.update('idle', 1, 'completed', false, 500)
  assert.deepEqual(events, [['idle', false], ['thinking', false], ['idle', false]])
  tracker.update('thinking', 2, undefined, true)
  tracker.resume(2000)
  tracker.update('idle', 2, 'completed', false, 2001)
  assert.deepEqual(events.slice(-2), [['writing', false], ['completed', true]])
})
