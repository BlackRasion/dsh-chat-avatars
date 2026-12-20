import { isEnglish } from './locale.js'
import { initial, size } from './art.js'

const MiB = 1024 ** 2
export const limits = { imageMB: 16, videoMB: 50, clip: 15, fps: 15, pixels: 2160000 }
const unsupported = '无法读取该素材，请换一张图片或浏览器可播放的视频。'

export function validate(file) {
  const video = ['video/mp4', 'video/webm'].includes(file.type)
  if (!video && !['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(file.type)) {
    throw Error('支持 JPG、PNG、GIF、WebP、MP4 和 WebM。')
  }
  const max = video ? limits.videoMB : limits.imageMB
  if (!file.size || file.size > max * MiB) throw Error(isEnglish() ? `Choose a valid file up to ${max} MB.` : `请选择不超过 ${max} MB 的有效文件。`)
  return video
}

function canvas(width, height) {
  const element = document.createElement('canvas')
  element.width = width
  element.height = height
  return element.getContext('2d')
}

function encode(ctx) {
  return new Promise((resolve, reject) => ctx.canvas.toBlob(
    blob => blob?.type === 'image/webp' ? resolve(blob) : reject(Error('浏览器不支持 WebP 编码。')),
    'image/webp', 0.91))
}

export async function photo(file, signal, preserve = false) {
  // Keep animated inputs native to preserve their timing and transparency.
  const bytes = new Uint8Array(await file.arrayBuffer())
  const signature = String.fromCharCode(...bytes.slice(0, 12))
  const type = signature.startsWith('GIF8') ? 'image/gif'
    : signature.startsWith('\x89PNG') ? 'image/png'
    : signature.endsWith('WEBP') ? 'image/webp'
    : signature.startsWith('\xff\xd8') ? 'image/jpeg' : null
  if (type !== file.type) throw Error(unsupported)
  const blob = new Blob([bytes], { type })
  const image = new Image()
  image.src = URL.createObjectURL(blob)
  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve
      image.onerror = () => reject(Error(unsupported))
    })
    signal.throwIfAborted()
    const { naturalWidth: w, naturalHeight: h } = image
    if (!w || !h || w * h > 32e6) throw Error('图片过大，请先缩小至 3200 万像素以内。')
    const item = { ...initial(), ratio: w / h }
    if (type !== 'image/jpeg') {
      let animated = true
      if (globalThis.ImageDecoder && await ImageDecoder.isTypeSupported(type)) {
        const decoder = new ImageDecoder({ data: bytes, type })
        try {
          await decoder.tracks.ready
          const track = decoder.tracks.selectedTrack
          animated = track.animated
          if (animated && track.frameCount * w * h > 48e6) throw Error('动图帧数或分辨率过高，请缩小后再试。')
        } finally { decoder.close() }
      }
      if (animated && w * h <= 1280 ** 2 && blob.size <= 6 * MiB) return { ...item, blob }
      if (animated && globalThis.ImageDecoder) throw Error('请将动图缩小到 1280 × 1280、6 MB 以内。')
      if (animated) throw Error('请使用支持动图解码的新版浏览器。')
    }
    signal.throwIfAborted()
    if (preserve && Math.max(w, h) <= 1280) return { ...item, blob }
    const scale = Math.min(1, 1280 / Math.max(w, h))
    const ctx = canvas(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)))
    ctx.drawImage(image, 0, 0, ctx.canvas.width, ctx.canvas.height)
    return { ...item, blob: await encode(ctx) }
  } finally { URL.revokeObjectURL(image.src) }
}

function wait(video, event, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted()
    const handlers = new AbortController()
    const options = { signal: handlers.signal }
    const timer = setTimeout(fail, 10000)
    function finish() {
      clearTimeout(timer)
      handlers.abort()
      resolve()
    }
    function fail() {
      reject(Error(unsupported))
      finish()
    }
    signal.addEventListener('abort', fail, options)
    video.addEventListener('error', fail, options)
    video.addEventListener(event, finish, options)
  })
}

export async function movie(video, file, signal) {
  video.muted = true
  video.playsInline = true
  const url = URL.createObjectURL(file)
  signal.addEventListener('abort', () => {
    video.pause()
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }, { once: true })
  const ready = wait(video, 'loadeddata', signal)
  video.src = url
  await ready
  // Locally recorded WebM may omit duration until the first seek.
  if (video.duration === Infinity) {
    const end = wait(video, 'seeked', signal)
    video.currentTime = Number.MAX_SAFE_INTEGER
    await end
  }
  if (!Number.isFinite(video.duration) || video.duration < 0.2) throw Error(unsupported)
  if (video.videoWidth * video.videoHeight > 3840 * 2160) throw Error('视频请先缩小到 4K 以内。')
  return { ...initial(), ratio: video.videoWidth / video.videoHeight }
}

// RIFF WebP container, full opaque frames only. Canvas handles the actual codec.
// https://developers.google.com/speed/webp/docs/riff_container
const le = (n, length) => Uint8Array.from({ length }, (_, i) => i < 4 ? n >>> (8 * i) : 0)
function chunk(name, ...parts) {
  const body = new Blob(parts)
  return new Blob([name, le(body.size, 4), body, new Uint8Array(body.size % 2)])
}

// Some canvas implementations include VP8X and an ICC profile before VP8.
async function bitstream(frame) {
  const data = new DataView(await frame.arrayBuffer())
  for (let i = 12; i + 8 <= data.byteLength;) {
    const id = data.getUint32(i)
    const length = data.getUint32(i + 4, true)
    const end = i + 8 + length + (length % 2)
    if (end > data.byteLength) break
    if (id === 0x56503820 || id === 0x5650384c) return frame.slice(i, end) // VP8 or VP8L
    i = end
  }
  throw Error('浏览器的视频帧格式不受支持。')
}

// Keep decoded frames under ~8.3 MiB at four bytes per pixel, even for long loops.
export function output(duration) {
  if (!Number.isFinite(duration) || duration < 0.2 || duration > limits.clip) throw Error('无效的视频时长。')
  const count = Math.ceil(duration * limits.fps)
  const side = Math.min(192, 8 * Math.floor(Math.sqrt(limits.pixels / count) / 8))
  return { count, side }
}

export async function loop(video, item, start, duration, signal, progress) {
  video.pause()
  const { count, side } = output(duration)
  const ctx = canvas(side, side)
  const dim = le(side - 1, 3)
  const parts = [
    'WEBP', chunk('VP8X', le(2, 4), dim, dim), chunk('ANIM', le(0, 6)),
  ]
  const [w, h] = size(item).map(n => side * n)
  const ms = duration * 1000 / count
  for (let i = 0; i < count; i++) {
    signal.throwIfAborted()
    const ready = wait(video, 'seeked', signal)
    video.currentTime = start + i * duration / count
    await ready
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, side, side)
    ctx.drawImage(video, (side - w) * item.x / 100, (side - h) * item.y / 100, w, h)
    const frame = await encode(ctx)
    parts.push(chunk('ANMF', new Uint8Array(6), dim, dim, le(Math.round((i + 1) * ms) - Math.round(i * ms), 3),
      le(2, 1), await bitstream(frame)))
    progress((i + 1) / count)
  }
  const blob = chunk('RIFF', ...parts).slice(0, undefined, 'image/webp')
  return { ...initial(), blob }
}
