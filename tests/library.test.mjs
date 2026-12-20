import test from 'node:test'
import assert from 'node:assert/strict'
import { archive, unpack, capacity } from '../src/archive.js'
import { avatar, initial, memberKey } from '../src/art.js'
import { remember } from '../src/library.js'
import { directory } from '../src/team.js'

const item = initial('日落')
const pair = {user:item, assistant:initial('潮汐'), team:'forest', appearance:{diameter:48}}
const signal = new AbortController().signal

test('portable settings omit IDs by default and support opt-in member overrides', async () => {
  const id = memberKey('private')
  const input = {...pair, [id]:item, sound:false, handoffSound:true,
    favorites:[{...item,zoom:2,x:0,y:100}], history:[{...initial(),design:{theme:'radio',seed:14}}]}
  const file = archive(input)
  assert.doesNotMatch(await file.text(),/private/)
  const restored = await unpack(archive(input,true),signal)
  assert.deepEqual(JSON.parse(JSON.stringify(restored)),JSON.parse(JSON.stringify(input)))
})

test('the team lead survives export without replacing the personal portrait', async () => {
  const input = {...pair,team:'whale',teamLead:true,assistant:{...pair.assistant,zoom:1.5}}
  const restored = await unpack(archive(input),signal)
  assert.deepEqual(avatar(restored,'assistant').design,{theme:'whale',seed:21})
  assert.equal(avatar(restored,'user').preset,item.preset)
  restored.teamLead = false
  assert.equal(avatar(restored,'assistant').zoom,1.5)
  assert.equal(avatar(restored,'assistant').preset,'潮汐')
})

test('bad headers, unknown presets, invalid crops and trailing bytes fail closed',async () => {
  for (const file of [new Blob(['no']),new Blob([archive(pair),'x']),
    archive({...pair,user:initial('__proto__')}),archive({...pair,user:{...item,zoom:-3}}),
    archive({...pair,favorites:Array(capacity+1).fill(item)})]) {
    await assert.rejects(unpack(file,signal))
  }
})

test('history ignores unrelated settings and retains distinct saved framing up to capacity',() => {
  let saved = remember(pair,{...pair,sound:true})
  assert.deepEqual(saved.history,[])
  for(let i=1;i<=18;i++) saved = remember(saved,{...saved,user:{...item,x:i,zoom:2}})
  assert.equal(saved.history.length,capacity)
  assert.equal(saved.history[0].x,17)
  assert.equal(pair.history,undefined)
})

test('keep short codes for ambiguous names and unknown senders independently of their art', () => {
  const dir = directory({members:[{id:'a',name:'Writer'},{id:'b',name:'Writer'},{id:'c',name:'Editor'}]}, {})
  dir.register('inherited')
  assert.deepEqual(['a','b','c','inherited'].map(dir.ambiguous), [true,true,false,true])
})

test('pins only mark matching art and are independent of display order', () => {
  const members = ['a','b','c'].map(id=>({id}))
  const custom = { [memberKey('a')]:item,[memberKey('b')]:item,[memberKey('c')]:initial('潮汐') }
  function signs(list) {
    const dir = directory({members:list},custom)
    return members.map(({id})=>{
      const button = {dataset:{},style:{setProperty(){}},toggleAttribute(){}}
      dir.decorate(button,id)
      return button.dataset.sign
    })
  }
  const result = signs(members)
  assert.equal(result[2],undefined)
  assert.notEqual(result[0],result[1])
  assert.deepEqual(result,signs(members.toReversed()))
})

test('the strip and overflow only mark distinct senders sharing a displayed image', () => {
  const members = ['a','b','c','d'].map(id=>({id}))
  const dir = directory({members},{
    [memberKey('a')]:item, [memberKey('b')]:item,
    [memberKey('c')]:initial('潮汐'), [memberKey('d')]:initial('潮汐'),
  })
  assert.equal(dir.pinsFor(['a','a','c']).size,0)
  const strip = dir.pinsFor(['a','b','c'])
  const roster = dir.pinsFor(['c','d','b','a'])
  assert.equal(strip.size,2)
  assert.notEqual(strip.get('a'),strip.get('b'))
  assert.equal(roster.size,4)
  for (const id of ['a','b']) assert.equal(strip.get(id),roster.get(id))
  assert.equal(dir.pinsFor(['b','c']).size,0)
})

test('different ocean palettes do not need pins for the same illustration slot', () => {
  const members = ['a','b'].map(id=>({id}))
  const dir = directory({members},Object.fromEntries(members.map(({id},i)=>
    [memberKey(id),{design:{theme:'tide',seed:i*6}}])))
  assert.equal(dir.pinsFor(['a','b']).size,0)
})

test('a small active subset still gets distinct pins after a full catalog cycle', () => {
  const members = Array.from('abcdefg',id=>({id}))
  const dir = directory({members},Object.fromEntries(members.map(({id})=>[memberKey(id),item])))
  const signs = dir.pinsFor(['a','g'])
  assert.notEqual(signs.get('a'),signs.get('g'))
  assert.deepEqual(signs,dir.pinsFor(['g','a']))
})
