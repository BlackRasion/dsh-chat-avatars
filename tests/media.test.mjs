import test from 'node:test'
import assert from 'node:assert/strict'
import { output, limits, validate } from '../src/media.js'
import { artwork, initial, size, zoomAt } from '../src/art.js'

test('all selectable clips stay within the decoded pixel budget', () => {
  for (let i = 20; i <= limits.clip * 100; i++) {
    const { side, count } = output(i / 100)
    assert.ok(side >= 96 && side <= 192)
    assert.ok(side * side * count <= limits.pixels)
  }
  assert.deepEqual(output(15), { side: 96, count: 225 })
  for (const length of [0, -2, Infinity, NaN, limits.clip + 1]) assert.throws(() => output(length))
})

test('reject unsupported, empty and oversized imports before decoding', () => {
  for (const type of ['video/mp4', 'video/webm', 'image/webp', 'image/jpeg', 'image/png', 'image/gif']) {
    const video = type.startsWith('video/')
    const size = (video ? limits.videoMB : limits.imageMB) * 1024 ** 2
    assert.equal(validate({ type, size }), video)
    assert.throws(() => validate({ type, size: size + 1 }))
    assert.throws(() => validate({ type, size: 0 }))
  }
  assert.throws(() => validate({ type: 'image/svg+xml', size: 1234 }))
})

test('zoom keeps the aspect ratio and cannot expose blank space', () => {
  assert.deepEqual(size({ ratio: 2, zoom: 1.5 }), [3, 1.5])
  assert.deepEqual(size({ ratio: 0.5, zoom: 2 }), [2, 4])
})

test('crop and role changes reuse live media URLs, replacing the asset releases them', async () => {
  const images = artwork()
  const user = { ...initial(), blob: new Blob(['test']) }
  const url = () => images.styles({ user }).user.split('"')[1]
  const first = url()
  user.zoom = 2
  assert.equal(url(), first)
  images.styles({})
  await assert.rejects(fetch(first))
  const second = url()
  assert.notEqual(first, second)
  images.release()
  await assert.rejects(fetch(second))
})

test('zoom follows the cursor without exposing empty edges', () => {
  const item = initial('日落')
  const zoomed = zoomAt(item, 2, 0.25, 0.75)
  assert.deepEqual([zoomed.x, zoomed.y], [25, 75])
  assert.deepEqual(zoomAt(zoomed, 0), item)
  assert.equal(zoomAt(item, 9).zoom, 4)
  assert.equal(zoomAt({ ...zoomed, x: 0 }, 1.5, 1, 0).x, 0)
})
