import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dragLimit, inReach, resistance, spring } from '../src/repulsion.js'
import { nextPalms } from '../src/palms.js'

test('accept a relaxed approach, reject an early or sideways release and allow retreat', () => {
  for (const size of [28,48,80]) {
    for (const distance of [180,420,800]) {
      assert.ok(inReach(.83,60,distance,size,false))
      assert.ok(!inReach(.5,0,distance,size,false))
      assert.ok(!inReach(1,150,distance,size,false))
      assert.ok(!inReach(.42,0,distance,size,true))
      assert.ok(!inReach(1.8,0,distance,size,true))
    }
  }
  assert.ok(!inReach(.8,0,800,48,false))
  assert.ok(inReach(.8,0,800,48,true))
})

test('motion slows to a stop before the remaining input loads the spring', () => {
  for (const limit of [0,.15,.4,.5,.7,.93]) {
    const {peak} = resistance(0,limit)
    assert.equal(resistance(-1,limit).travel,0)
    let last = 0, speed = 1
    for (let i=1;i<=500;i++) {
      const {travel,pressure} = resistance(peak*i/500,limit)
      const delta = (travel-last)*500/peak
      assert.ok(delta >= -1e-10 && delta <= speed+1e-10)
      assert.ok(pressure < 1e-10)
      last = travel
      speed = delta
    }
    assert.ok(speed < .04)
    assert.ok(Math.abs(last-limit) < 1e-10)
    assert.ok(Math.abs(resistance((peak+1)/2,limit).pressure-.5) < 1e-10)
    assert.equal(resistance(1.8,limit).pressure,1)
    assert.equal(resistance(1.8,limit).travel,resistance(peak,limit).travel)
  }
})

test('push-back has a small overshoot, reverses and settles at any refresh rate', () => {
  const start = {pressure:0,velocity:0,target:1}
  const crest = spring(start,.14)
  assert.ok(crest.pressure > 1.05 && crest.pressure < 1.13)
  for (const hz of [30,60,90,120,144]) {
    let state = start
    for (let i=0;i<hz/2;i++) state = {...spring(state,1/hz),target:1}
    assert.ok(Math.abs(state.pressure-spring(start,.5).pressure) < 1e-10)
    assert.ok(Math.abs(state.pressure-1) < .001)
    assert.ok(Math.abs(spring({...state,target:0},.5).pressure) < .001)
  }
})

test('each side can choose any palm independently and skips its own last pick', t => {
  const kinds = ['cat','pup','bear','hand']
  let sequence, previous = []
  t.mock.method(Math,'random',()=>sequence.shift())
  function pick(...indices) {
    sequence = indices
    const pair = [...nextPalms().matchAll(/data-palm="(.*?)"/g)].map(m=>m[1])
    assert.equal(pair.length,2)
    pair.forEach((kind,i)=>assert.notEqual(kind,previous[i]))
    previous = pair
    return pair
  }
  // Visit every ordered pair, with an intervening gesture to free both sides.
  for (const left of kinds) for (const right of kinds) {
    for (const desired of [[left,right].map((k,i)=>kinds.find(v=>v!==k && v!==previous[i])),[left,right]]) {
      const inputs = desired.map((k,i)=>{
        const pool = kinds.filter(v=>v!==previous[i])
        return (pool.indexOf(k)+.5)/pool.length
      })
      assert.deepEqual(pick(...inputs),desired)
    }
  }
})

test('even a diagonal pull keeps the two rounded silhouettes apart', () => {
  assert.equal(dragLimit(0,0,80,0),0)
  for (const size of [24,28,56,80]) for (const radius of [0,.15,.5]) {
    for (const [x,y] of [[0,205],[-172,98],[200,-200],[510,80]]) {
      const stop = dragLimit(x,y,size,radius)
      assert.ok(stop > 0 && stop < 1)
      // Exact distance between the two inset squares, less the rounded corners.
      const core = size*(1-2*radius)
      const gap = Math.hypot(...[x,y].map(n=>Math.max(0,Math.abs(n)*(1-stop)-core)))-size*2*radius
      assert.ok(gap >= Math.max(12,size*.32)-1e-8)
    }
  }
})
