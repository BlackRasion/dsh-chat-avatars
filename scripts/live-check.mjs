import { installSlot } from './slot.mjs'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

export async function checkLive(browser) {
  const page = await browser.newPage({ viewport:{width:890,height:640} })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.setDefaultTimeout(3000)
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start
    window.notes = 0
    AudioBufferSourceNode.prototype.start = function(...args) { window.notes++; return start.apply(this,args) }
  })
  await page.goto(pathToFileURL('dist/live.html').href + '#forest')
  assert.deepEqual(errors,[])
  assert.ok(await page.isChecked('#pat'))
  await page.locator('.av-team button').first().click()
  await page.locator('.av-team .av-hand').waitFor()
  assert.equal(await page.locator('.av-options').count(),0)
  await page.keyboard.press('Escape')
  await page.uncheck('#pat')
  const workers = page.locator('.av-team button')
  const avatars = page.locator('article [data-who=assistant]')
  assert.equal(await workers.count(), 4)
  const pins = page.locator('.av-team [data-sign]')
  assert.equal(await pins.count(),0)
  assert.equal(await workers.first().evaluate(el => el.offsetWidth), 32)
  if (process.env.AVATAR_CAPTURE) await page.screenshot({path:'dist/live.png'})
  const lead = page.locator('.av-live > .av-badge button')
  await lead.press('Enter')
  await page.keyboard.press('Escape')
  await page.locator('.av-options').waitFor({state:'detached'})
  assert.ok(await lead.evaluate(el => el === document.activeElement))
  // The chat partner must exist even before the first assistant text.
  await page.click('nav button:first-child')
  const busy = page.locator('article .av-working [data-who=assistant]')
  await busy.waitFor()
  assert.equal(await avatars.count(), 1)
  // The pre-reply portrait can receive a drag. A scroll cancels both
  // portraits in the top layer without interrupting the AI's status.
  const destination = await busy.boundingBox()
  await page.locator('article [data-who=user]').hover()
  await page.mouse.down()
  await page.mouse.move(destination.x+destination.width/2,destination.y+destination.height/2)
  await page.locator('.av-working .av-ready').waitFor()
  await page.mouse.up()
  await page.locator('.av-five:popover-open').waitFor()
  await page.evaluate(() => window.dispatchEvent(new Event('scroll')))
  assert.equal(await page.locator('.av-image[popover],.av-five,.av-airborne,.av-options').count(),0)
  await busy.click()
  await page.click('[data-action=echo]')
  assert.equal(await page.locator('article .av-comic').count(), 2)
  await page.keyboard.press('Escape')
  await page.click('nav button:nth-child(2)')
  await busy.waitFor({state:'detached'})
  assert.equal(await avatars.count(), 1)
  await lead.click()
  assert.deepEqual(await page.locator('.av-options button').evaluateAll(items => items.map(el => el.dataset.action)), ['pat','wave'])
  async function verifyWave(count, folded = false) {
    await page.click('[data-action=wave]')
    const timings = await page.locator('.av-team .av-image:visible,.av-more:visible').evaluateAll(els =>
      els.map(el => el.getAnimations().map(a => a.effect.getComputedTiming())))
    assert.equal(timings.length, count + Number(folded))
    assert.ok(timings.every(([a, extra], i) => a && !extra && a.endTime <= 1500 &&
      (!i || a.delay > timings[i-1][0].delay)))
    assert.equal(await page.locator('.av-team .av-cue').count(), count)
    assert.equal(await page.locator('.av-more .av-cue').count(), Number(folded))
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('.av-live .av-cue').count(), 0)
    return timings[1][0].delay - timings[0][0].delay
  }
  const four = await verifyWave(4)
  const toggle = page.locator('.av-toggle')
  const bar = page.locator('.av-live')
  const expanded = await bar.boundingBox()
  await toggle.click()
  assert.equal(await toggle.getAttribute('aria-expanded'),'false')
  assert.ok((await bar.boundingBox()).width < expanded.width)
  assert.equal(await page.locator('.av-more').textContent(),'+4')
  await page.click('.av-more')
  await page.locator('.av-roster:popover-open').waitFor()
  assert.equal(await page.locator('.av-roster .av-face').count(),4)
  await page.keyboard.press('Escape')
  await toggle.press('Enter')
  assert.equal(await toggle.getAttribute('aria-expanded'),'true')
  assert.equal(await page.locator('.av-team button:visible').count(),4)
  await page.check('#pat')
  await lead.hover()
  await page.mouse.down()
  await page.waitForFunction(() => {
    const img = document.querySelector('.av-live .av-image')
    return getComputedStyle(img,'::after').content !== 'none' && new DOMMatrix(getComputedStyle(img).transform).d < .6
  })
  await page.mouse.up()
  await page.uncheck('#pat')
  await workers.first().click()
  await page.click('[data-action=wave]')
  assert.equal(await page.locator('.av-team .av-cue').count(), 4)
  await page.check('#sound')
  await page.evaluate(() => { window.notes = 0 })
  await page.click('nav button:nth-child(3)')
  await page.locator('.av-team [data-phase=settling]').waitFor()
  await page.locator('.av-live > .av-badge .av-cue').waitFor({state:'attached'})
  assert.equal(await page.locator('.av-team [data-phase=completed]').count(),1)
  assert.equal(await page.evaluate(() => window.notes),0)
  await page.click('nav button:last-child')
  await page.locator('.av-live [data-phase=writing]').waitFor()
  await page.waitForTimeout(215)
  assert.equal(await page.locator('.av-live [data-phase=writing]').count(),1)
  await page.locator('.av-seal').waitFor()
  assert.equal(await page.evaluate(() => window.notes),1)
  if (process.env.AVATAR_CAPTURE) {
    await page.waitForTimeout(610)
    await page.screenshot({path:'dist/seal.png'})
  }
  await page.locator('.av-live').waitFor({state:'detached'})
  assert.equal(await page.locator('.av-live').count(), 0)
  assert.equal(await avatars.count(),1)
  assert.equal(await page.locator('#answer').getAttribute('data-av-role'),'continuation')
  await page.evaluate(() => document.getElementById('dispatch').setAttribute('data-turn-process-hidden','true'))
  assert.equal(await page.locator('#answer [data-who=assistant]').count(),1)
  await page.evaluate(() => document.getElementById('dispatch').removeAttribute('data-turn-process-hidden'))
  assert.equal(await avatars.count(),1)
  await page.evaluate(() => {document.getElementById('answer').dataset.chatTurn='2'})
  assert.equal(await avatars.count(),2)
  await page.click('nav button:nth-child(4)')
  await lead.click()
  assert.ok(await verifyWave(8) < four)
  await page.click('nav button:nth-child(5)')
  // Only the two bears are repeated among the four seats. The panda and
  // owl have matching portraits hidden in the overflow, not in the strip.
  assert.equal(await pins.count(),2)
  await workers.first().hover()
  assert.ok(await workers.first().evaluate(el => {
    const image = el.firstElementChild
    return getComputedStyle(el).outlineStyle === 'none' && getComputedStyle(image).outlineStyle === 'none' &&
      getComputedStyle(image,'::before').zIndex === '1'
  }))
  const reports = page.locator('#reports .av-member')
  await reports.first().hover()
  assert.equal(await page.locator('#reports .av-related').count(),2)
  assert.equal(await page.locator('.av-team .av-related').count(),1)
  assert.notEqual(await reports.first().getAttribute('data-sign'),await reports.nth(1).getAttribute('data-sign'))
  for (const face of [reports.first(),workers.first()]) {
    await face.click()
    assert.deepEqual(await page.locator('.av-options button').evaluateAll(items => items.map(el => el.dataset.action)), ['pat','wave','relay'])
    await page.keyboard.press('Escape')
  }
  const more = page.locator('.av-more')
  assert.equal(await more.textContent(), '+8')
  await lead.click()
  await verifyWave(4, true)
  assert.equal(await workers.first().evaluate(el => el.closest('.av-badge').dataset.phase),'waiting')
  await more.click()
  const popup = page.locator('.av-roster')
  await popup.waitFor()
  assert.equal(await popup.locator('.av-face').count(),12)
  assert.equal(await popup.locator('[data-sign]').count(),11)
  assert.equal(await pins.count(),2)
  assert.equal(await popup.locator('[data-sign]').first().getAttribute('data-sign'),await pins.first().getAttribute('data-sign'))
  if (process.env.AVATAR_CAPTURE) await page.screenshot({path:'dist/overflow.png'})
  await popup.locator('.av-face').last().scrollIntoViewIfNeeded()
  await page.evaluate(() => new Promise(requestAnimationFrame))
  await popup.locator('.av-face').last().click()
  await page.click('[data-action=pat]')
  await popup.locator('.av-hand').waitFor()
  await page.keyboard.press('Escape')
  await popup.waitFor({state:'hidden'})
  await page.setViewportSize({width:340,height:640})
  await page.waitForFunction(() => document.querySelectorAll('.av-team [data-sign]').length === 0)
  await page.setViewportSize({width:890,height:640})
  await pins.first().waitFor()
  assert.equal(await pins.count(),2)
  await page.setViewportSize({width:340,height:640})
  await page.click('nav button:nth-child(2)')
  assert.ok(await more.isVisible())
  assert.ok(await page.locator('.av-live').evaluate(el => el.scrollWidth <= el.clientWidth))
  await more.click()
  await popup.waitFor()
  await page.mouse.click(1,1)
  await popup.waitFor({state:'hidden'})
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  assert.deepEqual(errors,[])
  await page.setViewportSize({width:890,height:640})
  await page.goto('about:blank')
  await page.goto(pathToFileURL('dist/live.html').href)
  assert.ok(await page.isChecked('#sound'))
  // Two confirmed finishes inside the audio cooldown both fly, with only one note.
  await page.check('#handoffSound')
  const flight = page.locator('.av-flight')
  for (let i = 0; i < 2; i++) {
    await page.click('nav button:nth-child(3)')
    await flight.waitFor()
    if (i === 0) await checkArc(flight)
    await page.evaluate(() => window.dispatchEvent(new Event('scroll')))
    await page.waitForTimeout(150)
    assert.equal(await flight.count(),1)
    await flight.waitFor({state:'detached'})
    assert.equal(await page.evaluate(() => window.notes),1)
  }
  // A completion during a held pat should fly from the compact count after release.
  await page.evaluate(() => { window.notes = 0 })
  await page.check('#pat')
  await page.uncheck('#sound')
  await toggle.click()
  await page.click('nav button:nth-child(3)')
  await lead.hover()
  await page.mouse.down()
  await page.locator('.av-team [data-phase=completed]').waitFor({state:'attached'})
  await page.waitForTimeout(220)
  assert.equal(await page.locator('.av-flight').count(),0)
  await page.mouse.up()
  await page.locator('.av-more .av-flight').waitFor()
  await page.locator('.av-more .av-flight').waitFor({state:'detached'})
  assert.equal(await page.evaluate(() => window.notes),0)
  assert.deepEqual(errors,[])
  // Reopen the production slot with only old completions. No victory replay.
  await page.goto('about:blank')
  await page.setContent('<main data-conversation-session="one"><div data-composer-seat></div></main>')
  await installSlot(page)
  await page.evaluate(() => {
    const running = new Map([['a',{running:true}],['b',{running:true}]])
    window.detach = window.mountSlot({source:()=>{}},
      ['a','b'].map(id => ({id,name:'Very long matching name '.repeat(4)})), running)
  })
  await workers.first().waitFor()
  const labels = await page.locator('.av-team bdi').allTextContents()
  assert.equal(new Set(labels).size,2)
  assert.ok(await page.locator('.av-team bdi').evaluateAll(els => els.every(el =>
    el.scrollWidth <= el.clientWidth + 1 && el.firstChild.scrollWidth > el.firstChild.clientWidth)))
  await page.evaluate(() => {
    window.detach()
    const done = { projectionValues:{ subagentTiming:{lastTurnCompleted:true} } }
    window.detach = window.mountSlot({source:()=>{}}, undefined, new Map(), {a:done,b:done})
  })
  await page.waitForFunction(() => document.querySelector('main').style.getPropertyValue('--av-assistant'))
  assert.equal(await page.locator('.av-live,.av-cue').count(),0)
  await page.evaluate(() => window.detach())
  await page.close()
}

// Sample the actual rendered plane, including rotation and scale. It must
// launch in place, clear every intervening portrait and land on the lead.
async function checkArc(flight) {
  const result = await flight.evaluate(el => {
    const bar = el.closest('.av-live')
    const sender = el.parentElement
    const lead = bar.querySelector('[data-who=assistant]')
    const obstacles = [...bar.querySelectorAll('.av-team .av-face')].filter(face => face !== sender)
      .map(face => face.getBoundingClientRect())
    const animation = el.getAnimations()[0]
    const {delay,duration} = animation.effect.getTiming()
    const time = animation.currentTime
    const at = fraction => {
      animation.currentTime = delay + duration * fraction
      return el.getBoundingClientRect()
    }
    const centered = (a,b) => Math.hypot(a.x+a.width/2-b.x-b.width/2,a.y+a.height/2-b.y-b.height/2) < 2
    const start = centered(at(0),sender.getBoundingClientRect())
    const end = centered(at(1),lead.getBoundingClientRect())
    const apex = at(.5).bottom < bar.getBoundingClientRect().top
    const crossed = new Set()
    let clear = true
    for (let i=1; i<30; i++) {
      const r = at(i/30)
      for (const b of obstacles) if (r.left < b.right && r.right > b.left) {
        crossed.add(b)
        if (r.bottom >= b.top - 4) clear = false
      }
    }
    animation.currentTime = time
    return {start,end,apex,clear,crossed:crossed.size}
  })
  assert.deepEqual(result,{start:true,end:true,apex:true,clear:true,crossed:1})
}
