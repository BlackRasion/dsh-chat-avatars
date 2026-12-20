import { seedAnimations } from './animation-fixture.mjs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { installSlot } from './slot.mjs'
import { pathToFileURL } from 'node:url'

const animated = process.argv.includes('--animated')
const whale = process.argv.includes('--whale')
assert.ok(!(animated && whale), 'Run --whale and --animated separately')
async function replay(browser, enabled) {
  const page = await browser.newPage({ viewport: { width: 1024, height: 720 } })
  const cdp = await page.context().newCDPSession(page)
  await page.route('http://localhost/**', route => route.fulfill({contentType:'text/html',body:'<main></main>'}))
  await page.goto('http://localhost/')
  if (enabled) {
    await seedAnimations(page, whale ? 'whale' : animated ? null : 'forest')
    await page.reload()
  }
  await page.setContent('<style>body{margin:0}article{height:60px;line-height:48px}</style><main data-conversation-session="one"></main>')
  if (enabled) await installSlot(page)
  await page.evaluate(() => {
    const root = document.querySelector('main')
    const listeners = new Map()
    const members = Array.from({length:24}, (_,i) => ({id:'agent-'+i, name:'研究员'}))
    const data = Array.from({length:2000}, (_, i) => {
      const message = i % 5 === 0
        ? {kind:'turn-trigger',data:{source:{kind:'agent-message',senderSessionId:members[(i/5)%24].id}}}
        : i % 2 ? {kind:'user',data:{source:{kind:'user'}}}
        : {kind:'assistant-step',data:{blocks:[{kind:'text',text:'ok'}]}}
      const el = document.createElement('article')
      el.dataset.chatNodeKey = i
      el.dataset.chatFlowKind = message.kind
      el.textContent = 'Message ' + i
      root.append(el)
      return message
    })
    window.fixture = {
      listeners, members, root,
      source(key) {
        return {
          getSnapshot: () => data[key],
          subscribe(fn) {
            if (listeners.has(key)) throw Error('Duplicate subscription')
            listeners.set(key, fn)
            return () => listeners.delete(key)
          },
        }
      },
    }
    root.getBoundingClientRect()
  })
  const metrics = await page.evaluate(async ({ uploads, team }) => {
    const {root,members,listeners} = window.fixture
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
    const tasks = []
    const observer = new PerformanceObserver(list => tasks.push(...list.getEntries()))
    observer.observe({ type:'longtask' })
    await frame()
    const start = performance.now()
    window.detach = window.mountSlot?.(window.fixture, members)
    const mount = performance.now() - start
    for (let i=0; i<12; i++) await frame()
    if (window.detach && root.querySelectorAll('[data-av-role]').length !== 2000) throw Error('Missing layout reservations')
    if (team) {
      const lead = root.querySelector('[data-who=assistant] .av-image')
      const url = getComputedStyle(lead).backgroundImage.split('"')[1]
      if (!url?.startsWith('blob:')) throw Error('Expected shared beach dance URL')
      window.leadUrl = url
    }
    if (uploads) {
      for (const selector of ['.av-member .av-image','.av-face[data-who=user] .av-image']) {
        const image = getComputedStyle(root.querySelector(selector)).backgroundImage
        if (!image.includes('blob:')) throw Error('Missing animated avatar ' + selector)
      }
    }
    const steps = []
    const distance = root.scrollHeight - innerHeight
    let prev = await frame()
    for (let i=1; i<=180; i++) {
      scrollTo(0, distance * i / 180)
      listeners.get('1998')?.()
      const now = await frame()
      steps.push(now-prev)
      prev = now
    }
    await frame()
    await frame()
    if (window.detach && !root.lastElementChild.querySelector('.av-face')) throw Error('Missing last avatar')
    observer.disconnect()
    return {
      mountMs: +mount.toFixed(1),
      p95: +steps.sort((a,b)=>a-b)[Math.ceil(.95*steps.length)-1].toFixed(1),
      tasks: tasks.map(t=>Math.round(t.duration)),
      subscriptions: listeners.size,
    }
  }, { uploads: enabled && animated, team: enabled && whale })
  await cdp.send('HeapProfiler.collectGarbage')
  const { usedSize } = await cdp.send('Runtime.getHeapUsage')
  metrics.heapMiB = +(usedSize/1048576).toFixed(2)
  const residual = await page.evaluate(async () => {
    window.detach?.()
    if (window.leadUrl && await fetch(window.leadUrl).catch(() => null)) throw Error('Leaked team portrait')
    return window.fixture.listeners.size + document.querySelectorAll('[data-av-role],.av-member,.av-face').length
  })
  assert.equal(residual, 0)
  await page.close()
  return metrics
}

// Keep editor timings separate from scrolling. A smooth conversation can
// still hide a slow CSS background update when a portrait is reframed.
async function sliders(browser) {
  const page = await browser.newPage({viewport:{width:1000, height:1220}})
  await page.goto(pathToFileURL('dist/avatar-studio.html').href + '#teams')
  await page.locator('#status').filter({hasText:'当前工作区'}).waitFor()
  for (const pack of ['bloom', 'whale', 'bloom', 'whale']) {
    await page.click('#teams')
    await page.click('[data-set=' + pack + ']')
    for (const id of ['agent','zoom']) {
      if (id === 'zoom') {
        await page.click('#personal')
        await page.click('[data-role=assistant]')
      }
      const result = await page.locator('#' + id).evaluate(async input => {
        const handling = [], frames = []
        const frame = () => new Promise(requestAnimationFrame)
        let previous = await frame()
        for (let i = 0; i < 35; i++) {
          const start = performance.now()
          input.value = +input.min + (input.max - input.min) * (i % 10) / 10
          input.dispatchEvent(new Event('input'))
          const elapsed = performance.now() - start
          const now = await frame()
          if (i >= 5) {
            handling.push(elapsed)
            frames.push(now - previous)
          }
          previous = now
        }
        const p95 = list => +list.sort((a,b) => a-b)[Math.ceil(.95*list.length)-1].toFixed(1)
        return { inputP95:p95(handling), frameP95:p95(frames) }
      })
      console.log(JSON.stringify({ pack, slider:id, ...result }))
    }
  }
  await page.close()
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
try {
  if (whale) await sliders(browser)
  for (let round=1; round<=3; round++) {
    for (const enabled of round%2 ? [false,true] : [true,false]) {
      console.log(JSON.stringify({ round, animated, whale, enabled, ...await replay(browser, enabled) }))
    }
  }
} finally { await browser.close() }
