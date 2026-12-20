import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rebound, squeeze } from '../src/rhythm.js'
import { render } from '../src/foley.js'
import { audition, palettes } from '../scripts/palettes.js'

test('pat starts at contact, decays without inverting the image and ends at rest', () => {
  for (const depth of [.26, .72]) {
    const frames = rebound(depth)
    assert.equal(frames[0].transform, squeeze(depth))
    assert.equal(frames.at(-1).transform, squeeze(0))
    const heights = frames.map(f => Number(f.transform.split(', ')[1].slice(0, -1)))
    assert.ok(Math.min(...heights) > .27)
    assert.ok(Math.max(...heights) < 1.41)
    assert.ok(heights[8] > heights[24] && heights[24] > 1)
  }
})

test('every audition has three distinct, bounded voices with quiet endpoints', () => {
  for (const rate of [44100, 48000]) {
    for (const cue of Object.keys(palettes[0][1])) {
      const versions = palettes.map((_, i) => audition(i, rate, cue, 1))
      const choice = ['call', 'answer', 'relay'].includes(cue) ? 2
        : ['first', 'second', 'chord', 'harmony', 'wave'].includes(cue) ? 1 : 0
      assert.deepEqual(render(rate, cue, 1), versions[choice])
      for (const [i, samples] of versions.entries()) {
        assert.ok(samples[0] === 0)
        assert.ok(samples.some(v => Math.abs(v) > .015))
        assert.ok(samples.every(v => Math.abs(v) < .231))
        assert.ok(Math.abs(samples.at(-1)) < .0001)
        for (const prev of versions.slice(0, i)) assert.notDeepEqual(samples, prev)
      }
    }
  }
})

test('snuggle sketches stay inside the gesture with similar energy and quiet edges', async () => {
  const { sketch, variants } = await import('../scripts/snuggle.js')
  for (const rate of [44100, 48000]) {
    const peaks = new Set()
    for (const id of variants.keys()) {
      const samples = sketch(rate, id)
      if (id === 4) assert.deepEqual(render(rate, 'visit'), samples)
      assert.ok(samples.length <= rate * 1.38)
      assert.equal(samples[0], 0)
      assert.equal(samples.at(-1), 0)
      const rms = Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length)
      assert.ok(rms > .008 && rms < .011)
      const peak = samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0)
      assert.ok(peak < .22)
      peaks.add(peak)
    }
    assert.equal(peaks.size, variants.length)
  }
})

test('completion chime ends quietly before the seal lifts', () => {
  for (const rate of [44100,48000,96000]) {
    const samples = render(rate, 'seal')
    assert.ok(samples.length <= rate * .5)
    assert.ok(samples.some(v => Math.abs(v) > .015))
    assert.ok(samples.every(v => Math.abs(v) <= .231))
    assert.ok(Math.abs(samples.at(-1)) < .0001)
  }
})

test('five high-five candidates fit the rebound, keep similar levels and avoid clipping', async () => {
  const { takes, sample } = await import('../scripts/claps.js')
  assert.equal(takes.length,5)
  for (const rate of [44100,48000,96000]) for (const power of [.18,.1875,.3]) {
    const seen = []
    for (const index of takes.keys()) {
      const samples = sample(index,rate,power)
      if (index === 1) {
        assert.equal(samples.length, Math.ceil(rate * 118 / 1000))
        assert.deepEqual(render(rate, 'five', power), samples)
      }
      assert.ok(samples.length < rate*.26)
      assert.equal(samples[0],0)
      assert.ok(Math.abs(samples.at(-1)) < .0001)
      assert.ok(samples.every(x=>Math.abs(x) < .231))
      const energy = samples.reduce((sum,x)=>sum+x*x,0)/rate
      assert.ok(energy > .00004 && energy < .00007)
      for (const before of seen) assert.notDeepEqual(before,samples)
      seen.push(samples)
    }
  }
})
