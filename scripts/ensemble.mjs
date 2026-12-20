import { build } from 'esbuild'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

export async function checkEnsemble(browser) {
  const page = await browser.newPage({ viewport: {width:940,height:880} })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.setDefaultTimeout(4500)
  await page.goto(pathToFileURL('dist/avatar-studio.html').href + '#teams')
  const first = page.locator('#missions .av-face:visible').first()
  const cues = page.locator('#collab .av-cue')
  const choose = async name => {
    await first.click({button:'right'})
    assert.equal(await page.locator('.av-options bdi').textContent(), await first.getAttribute('title'))
    assert.ok(await page.locator('.av-options button').first().evaluate(el => el === el.getRootNode().activeElement))
    await page.locator('[data-action=' + name + ']').click()
  }
  await choose('wave')
  assert.equal(await cues.count(), 3)
  await page.keyboard.press('Escape')
  assert.equal(await cues.count(), 0)
  await page.click('#reports')
  await choose('relay')
  await page.locator('.brief .av-cue').waitFor({state:'attached'})
  assert.equal(await cues.count(), 2)
  await page.click('#working')
  assert.equal(await cues.count(), 0)
  await choose('pat')
  await first.locator('.av-hand').waitFor()
  await page.click('#pages')
  await page.check('input[value=pat]')
  await page.click('#teams')
  await page.click('#reports')
  await first.hover()
  await page.mouse.down()
  await first.locator('.av-hand').waitFor()
  await page.mouse.up()
  assert.equal(await cues.count(), 2)
  await page.evaluate(() => window.dispatchEvent(new Event('scroll')))
  assert.equal(await cues.count(), 0)
  await first.press('Enter')
  await page.locator('[data-action=wave]').press('Enter')
  await cues.first().waitFor({state:'detached'})
  await page.emulateMedia({reducedMotion:'reduce'})
  await first.press('Space')
  assert.equal(await page.locator('.av-hand,.av-cue').count(), 0)
  await page.click('#pages')
  const relay = page.locator('#auto-relay')
  assert.equal(await relay.isChecked(), true)
  const handoff = page.locator('#handoff-sound')
  assert.ok(!await handoff.isChecked() && await handoff.isEnabled())
  await page.check('#sound-on')
  await page.uncheck('#action-sound')
  await handoff.check()
  await relay.uncheck()
  assert.ok(await handoff.isDisabled())
  await page.uncheck("#live-on")
  await page.uncheck('#status-on')
  await page.uncheck('#actions-on')
  assert.ok(await relay.isDisabled())
  await page.click('#save')
  await page.locator('#status').filter({hasText:'已保存'}).waitFor()
  await page.reload()
  await page.locator('#working:visible').waitFor()
  assert.ok(await first.isDisabled())
  assert.equal(await page.locator('#missions .av-badge[data-phase=idle]').count(), 3)
  await page.click('#pages')
  assert.ok(!await relay.isChecked())
  assert.ok(!await page.isChecked("#live-on"))
  assert.ok(await relay.isDisabled())
  await page.check('#actions-on')
  assert.ok(await relay.isEnabled())
  assert.ok(await handoff.isChecked() && await handoff.isDisabled())
  await relay.check()
  assert.ok(await handoff.isEnabled() && !await page.isChecked('#action-sound'))
  await page.check('#status-on')
  await page.click('#teams')
  assert.equal(await page.locator('#missions .av-badge[data-phase=idle]').count(), 0)
  assert.deepEqual(errors, [])
  await checkLiveTurn(page)
  await page.close()
}

// Drive the production controller with synthetic turn changes, no live agents.
async function checkLiveTurn(page) {
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.goto('about:blank')
  const bundle = await build({
    stdin:{resolveDir:process.cwd(), contents:"export * from './src/motion.js'; export {liveBar} from './src/live.js'"},
    bundle:true, write:false, format:'iife', globalName:'motion',
  })
  await page.addScriptTag({content:bundle.outputFiles[0].text})
  const result = await page.evaluate(async () => {
    document.body.innerHTML = '<div id="receiver">AI</div><main><div data-chat-turn="4"></div></main>'
    const root = document.querySelector('main')
    const [a, b, c] = ['one','one','two'].map(id => motion.memberFace(id))
    for (const button of [a,b,c]) {
      button.classList.add('av-member')
      button.style.cssText = 'width:32px;height:32px'
      root.firstChild.append(button)
    }
    let notes = 0
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      notes++
      return start.apply(this, args)
    }
    const actions = motion.interactions(root, null, document.querySelector('#receiver'))
    async function count(turn, live) {
      actions.observeTurn(turn, live)
      await new Promise(requestAnimationFrame)
      const cues = document.querySelectorAll('.av-cue').length
      actions.stop()
      return cues
    }
    const counts = [await count(3,false), await count(4,true)]
    actions.enable({ autoRelay: true, sound: true })
    counts.push(await count(4,true))
    root.firstChild.dataset.chatTurn = '5'
    counts.push(await count(5,true), await count(5,true))
    actions.enable({autoRelay:true, liveBar:false})
    root.firstChild.dataset.chatTurn = '6'
    counts.push(await count(6,true))
    root.firstChild.dataset.chatTurn = '7'
    counts.push(await count(7,true))
    const defaultNotes = notes
    actions.play('wave', a)
    counts.push(...[a,b,c].map(el => el.querySelectorAll('.av-cue').length))
    actions.stop()
    actions.play('relay', a)
    const manualNotes = notes - defaultNotes
    actions.dispose()
    counts.push(document.querySelectorAll('.av-cue').length)
    // Separate sessions avoid the four-second handoff cooldown.
    function handoffNotes({sound = true, focused = true, hidden = false} = {}) {
      const before = notes
      const test = motion.interactions(root, null, document.querySelector('#receiver'))
      test.enable({ sound, handoffSound:true, actionSound:false })
      document.hasFocus = () => focused
      Object.defineProperty(document, 'hidden', {configurable:true, value:hidden})
      test.handoff(a, [c])
      test.handoff(c)
      test.dispose()
      delete document.hasFocus
      delete document.hidden
      return notes - before
    }
    return {
      counts, defaultNotes, manualNotes, foreground: handoffNotes(),
      blurred: handoffNotes({focused:false}), hidden: handoffNotes({hidden:true}),
      muted: handoffNotes({sound:false}),
    }
  })
  // Replay delivery races independently of the audio cooldown. Mock only the
  // renderer, so every dispatch from the real bar is counted, including retries.
  const deliveries = await page.evaluate(async () => {
    const root = document.querySelector('main')
    root.dataset.conversationSession = 'one'
    root.innerHTML = '<div data-composer-seat></div>'
    const calls = []
    const bar = motion.liveBar(root, {handoff(origin) { calls.push(origin.title); return true }})
    const space = {members:[{id:'a',name:'Research'}]}
    const sessions = {one:{values:{subagentCatalog:space.members}}}
    bar.configure(space, {team:'forest'}, {})
    const change = (running, endedAt) => {
      const timing = {lastTurnCompleted:true,lastTurnEndedAt:endedAt}
      bar.update(space,sessions,{a:{running,projectionValues:{subagentTiming:timing}}})
    }
    const wait = () => new Promise(resolve => setTimeout(resolve,180))
    change(false,90) // history
    change(true,90)
    change(false,90) // previous result arriving before the new one
    await wait()
    const history = calls.length
    change(false,101)
    change(true,101) // interrupted before takeoff
    change(false,101)
    await wait()
    const first = calls.length
    change(true,101)
    change(false,101)
    change(false,101)
    await wait()
    const repeated = calls.length
    change(true,101)
    change(false,102)
    await wait()
    bar.clear()
    return [history, first, repeated, calls.length]
  })
  assert.deepEqual(deliveries, [0,1,1,2])
  assert.deepEqual(result, {
    counts: [0,0,0,0,0,2,0,1,0,1,0], defaultNotes: 0, manualNotes: 2,
    foreground: 1, blurred: 0, hidden: 0, muted: 0,
  })
}
