import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rebound, squeeze } from '../src/rhythm.js'
import { render, score } from '../src/foley.js'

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

const rates = [44100, 48000, 96000]

function checkSignal(samples, cue) {
  assert.equal(samples[0], 0, cue)
  assert.ok(Math.abs(samples.at(-1)) < .0001, cue)
  assert.ok(samples.some(x => Math.abs(x) > .015), cue)
  assert.ok(samples.every(x => Math.abs(x) < .231), cue)
  return samples.reduce((sum, x) => sum + x * x, 0)
}

test('gesture cues are distinct, audible and start and end quietly', () => {
  for (const rate of rates) {
    const heard = []
    for (const cue of Object.keys(score)) {
      const samples = render(rate, cue, 1)
      checkSignal(samples, cue)
      for (const other of heard) assert.notDeepEqual(samples, other, cue)
      heard.push(samples)
    }
  }
})

test('Sunday leaves time for takeoff and fits the visit at a consistent level', () => {
  for (const rate of rates) {
    const samples = render(rate, 'visit')
    assert.equal(samples.length, Math.round(rate * 1.32))
    assert.ok(samples.subarray(0, Math.round(rate * .279)).every(x => x === 0))
    const rms = Math.sqrt(checkSignal(samples, 'visit') / samples.length)
    assert.ok(rms > .008 && rms < .011)
  }
})

test('completion chime ends quietly before the seal lifts', () => {
  for (const rate of rates) {
    const samples = render(rate, 'seal')
    assert.ok(samples.length <= rate * .5)
    checkSignal(samples, 'seal')
  }
})

test('high-five pitch follows the drag without changing duration or clipping', () => {
  for (const rate of rates) {
    let previous
    for (const power of [.18, .1875, .3]) {
      const samples = render(rate, 'five', power)
      assert.equal(samples.length, Math.ceil(rate * .118))
      const energy = checkSignal(samples, 'five') / rate
      assert.ok(energy > .00004 && energy < .00007)
      if (previous) assert.notDeepEqual(previous, samples)
      previous = samples
    }
  }
})
