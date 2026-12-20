import { render } from './foley.js'

export const soundEnabled = settings => settings.sound !== false

export function instrument(synthesize = render) {
  let context, timer, held = false
  function close() {
    clearTimeout(timer)
    context?.close().catch(() => {})
    context = null
  }
  function idle() {
    clearTimeout(timer)
    if (!held && context) timer = setTimeout(close, 8000)
  }
  function prepare(resume = true) {
    if (!window.AudioContext) return
    try {
      const ctx = context ??= new AudioContext({ latencyHint: 'interactive' })
      if (resume && ctx.state === 'suspended') ctx.resume().catch(() => {})
      idle()
      return ctx
    } catch {
      close()
    }
  }
  // Keep the unlocked context through long turns without playing silent audio.
  function hold(on) {
    held = on
    if (on && navigator.userActivation?.hasBeenActive) prepare()
    else idle()
  }
  function note(signal, cue, delay = 0, power = 0) {
    if (signal.aborted || document.hidden) return
    const ctx = prepare()
    if (ctx) play(ctx, signal, cue, delay, power)
  }

  // Only an audible tab may claim a turn. Keep the lock through delivery
  // skew and the closing animation without storing any session history.
  async function complete(signal, delay, session, turn) {
    if (signal.aborted) return
    const ctx = prepare(false)
    if (!ctx) return
    if (ctx.state === 'suspended') {
      if (!navigator.userActivation?.hasBeenActive) return
      try { await ctx.resume() } catch { return }
    }
    const ready = () => !signal.aborted && context === ctx && ctx.state === 'running'
    if (!ready()) return
    if (session && turn != null) {
      try {
        const key = 'avatar-studio:completion:' + session + ':' + turn
        await navigator.locks.request(key, { ifAvailable: true }, lock => {
          if (!lock || !ready()) return
          play(ctx, signal, 'seal', delay)
          return new Promise(resolve => setTimeout(resolve, 5000))
        })
        return
      } catch {
        // Web Locks can be blocked or unavailable on HTTP origins.
      }
    }
    if (ready()) play(ctx, signal, 'seal', delay)
  }

  function play(ctx, signal, cue, delay, power) {
    try {
      const data = synthesize(ctx.sampleRate, cue, power)
      const source = ctx.createBufferSource()
      source.buffer = ctx.createBuffer(1, data.length, ctx.sampleRate)
      source.buffer.copyToChannel(data, 0)
      const volume = ctx.createGain()
      source.connect(volume).connect(ctx.destination)
      const cancel = () => {
        const now = ctx.currentTime
        volume.gain.setValueAtTime(1, now)
        volume.gain.linearRampToValueAtTime(0, now + .008)
        source.stop(now + .008)
      }
      source.onended = () => {
        signal.removeEventListener('abort', cancel)
        source.disconnect()
        volume.disconnect()
      }
      source.start(ctx.currentTime + delay / 1000)
      signal.addEventListener('abort', cancel, { once: true })
    } catch {
      // Audio may be unavailable in embedded browsers. Keep gestures working.
      close()
    }
  }
  return { note, complete, close, hold }
}
