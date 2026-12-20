import test from 'node:test'
import assert from 'node:assert/strict'
import { avatar, initial, workspaceDefaults } from '../src/art.js'
import { soundEnabled } from '../src/sound.js'
import { automatic, memberStyle, memberKey, roster, mark, directory, recentMembers } from '../src/team.js'
import { sets, portrait } from '../src/sets.js'

test('new workspaces use the beach lead and sound without replacing saved choices', () => {
  const fresh = workspaceDefaults({})
  assert.equal(soundEnabled(fresh),true)
  assert.equal(fresh.team,'whale')
  assert.deepEqual(avatar(fresh,'assistant').design,{theme:'whale',seed:sets.whale.samples[3]})
  for (let i=0; i<50; i++) {
    const { design } = automatic(undefined,String(i))
    assert.equal(design.theme,'whale')
    assert.notEqual(design.seed,sets.whale.samples[3])
  }
  const manual = initial('星球')
  assert.equal(avatar(workspaceDefaults({assistant:manual}),'assistant'),manual)
  const saved = workspaceDefaults({team:'forest',sound:false})
  assert.equal(saved.team,'forest')
  assert.equal(soundEnabled(saved),false)
  assert.equal(workspaceDefaults({team:'whale',teamLead:false}).teamLead,false)
})

test('only local descendants, including nested agents, once per ID', () => {
  const catalog = (...subagentCatalog) => ({values:{subagentCatalog}})
  const projections = {
    root: catalog({id:'a',name:'研究员'}, {id:'b',name:'研究员'}, {id:'e',mode:'external'}, null),
    a: catalog({id:'c',label:'审核'}, {id:'root'}),
    b: catalog({id:'c'}),
    other: catalog({id:'d'}),
  }
  const list = roster({sessionIds:['root']}, projections)
  assert.deepEqual(list.map(m => m.id), ['a','b','c'])
  assert.equal(list[2].name, '审核')
  assert.notEqual(mark('a'), mark('b'))
  assert.deepEqual(roster({sessionIds:['fork']}, projections), [])
})

test('fresh sessions and reused art never inherit another member override', () => {
  const ids = Array.from({length:100}, (_,i) => 'agent-' + i)
  for (const team of Object.keys(sets)) {
    const style = id => memberStyle({team}, {}, id)
    const expected = ids.map(style)
    assert.deepEqual(ids.slice().reverse().map(style).reverse(), expected)
    const overrides = { [memberKey(ids[0])]: 'custom' }
    assert.equal(memberStyle({team}, overrides, ids[0]), 'custom')
    for (const id of ids.slice(1)) assert.equal(memberStyle({team}, overrides, id), style(id))
  }
})

test('the beach dance is reserved for the main AI, including newly created members', () => {
  const group = Array.from({length:100}, (_,i) => memberStyle({team:'whale'}, {}, 'agent-' + i))
  const expected = sets.whale.samples.filter((_, i) => i !== 3)
  assert.equal(new Set(group).size, expected.length)
  for (const n of expected) assert.ok(group.some(style => style.includes(portrait('whale', n))))
})

test('personal gallery and team previews share six distinct named portraits per set', () => {
  for (const [theme, set] of Object.entries(sets)) {
    assert.equal(set.names.length, set.samples.length)
    assert.equal(new Set(set.names).size, 6)
    assert.equal(new Set(set.samples.map(seed => portrait(theme, seed))).size, 6)
    for (const [index, seed] of set.samples.entries()) assert.equal(seed % 6, index)
  }
})

const collision = ['1256','1831'].map(n => 'session-00000000-0000-4000-8000-00000000' + n)

test('matching marks split only within the current directory, including saved overrides', () => {
  const ids = collision
  const members = ids.map(id => ({ id, name: 'researcher' }))
  assert.deepEqual(ids.map(mark), ['MYJF','MYJF'])
  const single = { members: members.slice(0,1) }
  assert.equal(directory(single, {}).code(ids[0]), 'MYJF')
  for (const list of [
    directory({ members }, {}),
    directory({ members: members.toReversed() }, {}),
    directory(single, { [memberKey(ids[1])]: {} }),
  ]) {
    assert.deepEqual(ids.map(list.code), ['MYJF1','MYJF2'])
    assert.equal(list.label(ids[0]), 'researcher · MYJF1')
  }
})

test('historical senders can precede the catalog and must not invent roster entries', () => {
  const ids = collision
  const live = directory(null, {})
  assert.equal(live.register(ids[1]), false)
  assert.equal(live.register(ids[0]), true)
  assert.equal(live.register(ids[1]), false)
  assert.deepEqual([...live.ids], [])
  const editor = directory({ senders: ids }, {})
  assert.deepEqual(ids.map(live.code), ['MYJF1','MYJF2'])
  assert.deepEqual(ids.map(editor.code), ids.map(live.code))
})

test('latest activity wins across nested agents, ties and missing clocks keep directory order', () => {
  const catalog = subagentCatalog => ({values:{subagentCatalog}})
  const members = roster({sessionIds:['root']}, {
    root:catalog([{id:'x',createdAt:10},{id:'y',createdAt:30},{id:'z',createdAt:60}]),
    x:catalog([{id:'nested',createdAt:15}]),
    nested:{values:{subagentTiming:{active:{since:40,through:90}}}},
  })
  const space = {members, summaries:{
    x:{updatedAt:20,projectionValues:{subagentTiming:{lastTurnEndedAt:60}}},
    y:{updatedAt:70}, orphan:{updatedAt:NaN},
  }}
  const ids = ['x','y','z','nested','orphan','other']
  assert.deepEqual(recentMembers(space, ids), ['nested','y','x','z','orphan','other'])
})
