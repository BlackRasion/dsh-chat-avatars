import test from 'node:test'
import assert from 'node:assert/strict'
import { participants } from '../src/live.js'

test('only local direct children join the active team, live status overrides summaries', () => {
  const projections = {
    main:{ values:{subagentCatalog:[{id:'a'},{id:'b'},{id:'remote',mode:'external'},null]} },
    a:{ values:{subagentCatalog:[{id:'nested'}]} },
  }
  const live = new Map([['a',{running:true}],['b',{pendingInteraction:{}}],['nested',{running:true}]])
  assert.deepEqual([...participants('main',projections,{a:{running:false}},live)], [['a',{phase:'working',endedAt:undefined}],['b',{phase:'waiting',endedAt:undefined}]])
  assert.equal(participants('other',projections,{},live).size,0)
})

test('two members finishing together retain separate identities and the same end clock', () => {
  const projections = {main:{values:{subagentCatalog:[{id:'a'},{id:'b'}]}}}
  const closed = {projectionValues:{subagentTiming:{lastTurnCompleted:true,lastTurnEndedAt:42}}}
  const members = participants('main', projections, {a:closed, b:closed})
  assert.deepEqual([...members], [
    ['a',{phase:'completed',endedAt:42}],
    ['b',{phase:'completed',endedAt:42}],
  ])
})

test('stopping without an explicit normal end does not count as success', () => {
  const projections = { main:{values:{subagentCatalog:[{id:'a'}]}} }
  const state = timing => participants('main',projections,{a:{projectionValues:{subagentTiming:timing}}}).get('a').phase
  assert.equal(state({active:{since:1}}),'working')
  assert.equal(state({lastTurnCompleted:false}),'idle')
  assert.equal(state({}),'idle')
  assert.equal(state({lastTurnCompleted:true}),'completed')
})

test('an explicit failure takes priority over an old success, never over a new run', () => {
  const projections = {main:{values:{subagentCatalog:[{id:'a'}]}}}
  const summaries = {a:{projectionValues:{subagentTiming:{lastTurnCompleted:true}}}}
  const state = running => participants('main', projections, summaries,
    new Map([['a',{running, completionFailed:true}]])).get('a').phase
  assert.equal(state(false), 'error')
  assert.equal(state(true), 'working')
})

test('a newer child summary wins over the cached projection', () => {
  const projections = {main:{values:{subagentCatalog:[{id:'a'}]}},
    a:{values:{subagentTiming:{lastTurnCompleted:false,lastTurnEndedAt:4}}}}
  const summaries = {a:{running:false,projectionValues:{subagentTiming:{lastTurnCompleted:true,lastTurnEndedAt:5}}}}
  assert.equal(participants('main',projections,summaries).get('a').phase,'completed')
})

test('a settled summary supersedes an older active projection in either order', () => {
  const active = { active:{since:2,through:3} }
  const ended = { lastTurnEndedAt:4,lastTurnCompleted:true }
  for (const [detail, listed] of [[active,ended],[ended,active]]) {
    const projections = {main:{values:{subagentCatalog:[{id:'a'}]}},a:{values:{subagentTiming:detail}}}
    const summaries = {a:{projectionValues:{subagentTiming:listed}}}
    assert.equal(participants('main',projections,summaries).get('a').phase,'completed')
  }
})

test('a new run settling must not replay the previous success while waiting for its own result', () => {
  const projections = {main:{values:{subagentCatalog:[{id:'a'}]}},
    a:{values:{subagentTiming:{lastTurnCompleted:true,lastTurnEndedAt:2}}}}
  const summaries = {a:{projectionValues:{subagentTiming:{active:{since:3,through:4}}}}}
  const live = new Map([['a',{running:false}]])
  assert.equal(participants('main',projections,summaries,live).get('a').phase,'idle')
})
