import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

// Two-frame red/blue GIF. Catch a background shorthand wiping the image on hover.
export const gif = Buffer.from('R0lGODlhCAAIAHD/MSH/C05FVFNDQVBFMi4wAwEAAAAh+QQFMgACACwAAAAACAAIAIEAAP79AAAA/wD///8IDwADCBxIsKDBgwgTKkwYEAAh+QQFMgACACwAAAAACAAIAIEAAP79AAAA/wD///8IDwABCBxIsKDBgwgTKkwYEAA7', 'base64')

export async function checkPat(browser) {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(4000)
  await page.goto(pathToFileURL(resolve('dist/avatar-studio.html')).href)
  await page.locator('[data-role=assistant]').click()
  await page.locator('#file').setInputFiles({ name: 'sample.gif', mimeType: 'image/gif', buffer: gif })
  await page.locator('#status').filter({ hasText: '预览中' }).waitFor()
  await page.click('#pages')
  const ai = page.locator('#from-ai button')
  const picture = ai.locator('.av-image')
  const background = () => picture.evaluate(el => getComputedStyle(el).backgroundImage)
  const original = await background()
  assert.match(original, /blob:/)
  await ai.hover()
  await page.mouse.down()
  assert.equal(await background(), original)
  await page.mouse.up()
  await ai.locator('.av-hand').waitFor()
  assert.equal(await page.locator('.av-options').count(),0)
  await ai.click({button:'right'})
  await page.locator('[data-action=echo]').click()
  assert.equal(await page.locator('.av-comic').count(), 2)
  await page.click('[data-kind=stop]')
  await page.check('input[value=pat]')
  async function measure(ms) {
    await ai.hover()
    await page.mouse.down()
    await picture.evaluate((el, t) => {
      const press = el.getAnimations()[0]
      press.pause()
      press.currentTime = t
    }, ms)
    const palm = await ai.evaluate((el, time) => {
      const hand = el.querySelector('.av-hand')
      const animation = hand.getAnimations()[0]
      animation.pause()
      animation.currentTime = time
      const rect = hand.querySelector('svg').getBoundingClientRect()
      const top = el.querySelector('.av-image').getBoundingClientRect().top
      const width = el.offsetWidth
      return {
        width: rect.width / width,
        overlap: (rect.bottom - top) / width,
        center: (rect.left + rect.width / 2 - el.getBoundingClientRect().left) / width,
        angle: new DOMMatrix(getComputedStyle(hand).transform).b,
      }
    }, ms)
    assert.ok(palm.width < .77 && palm.width > .68)
    assert.ok(palm.overlap > .05 && palm.overlap < .16)
    assert.ok(Math.abs(palm.center - .5) < .06)
    assert.equal(palm.angle, 0)
    const depth = await picture.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).d)
    assert.equal(await background(), original)
    await page.mouse.up()
    assert.equal(await page.locator('.av-options').count(), 0)
    const peak = await picture.evaluate(el => {
      const bounce = el.getAnimations()[0]
      return Math.max(...bounce.effect.getKeyframes().map(frame => new DOMMatrix(frame.transform).d))
    })
    if (ms === 60) {
      assert.equal(await page.locator('#from-me .av-image').evaluate(el => el.getAnimations().length), 0)
    }
    await page.locator('.av-hand').waitFor({ state: 'detached' })
    return { depth, peak }
  }
  const tap = await measure(60)
  const hold = await measure(950)
  assert.ok(hold.depth < .33 && hold.depth < tap.depth)
  assert.ok(hold.peak > 1.35 && hold.peak > tap.peak && tap.peak > 1.1)
  for (let i = 0; i < 4; i++) await ai.click()
  assert.equal(await page.locator('.av-hand').count(), 1)
  await page.evaluate(() => window.dispatchEvent(new Event('scroll')))
  assert.equal(await page.locator('.av-hand').count(), 0)
  await ai.focus()
  await page.keyboard.down('Space')
  await page.locator('.av-hand').waitFor()
  const peer = page.locator('#from-me .av-image')
  await page.waitForFunction(() => {
    const other = document.querySelector('main').shadowRoot.querySelector('#from-me .av-image')
    return new DOMMatrix(getComputedStyle(other).transform).d < .8
  })
  await page.keyboard.up('Space')
  await peer.evaluate(el => el.getAnimations()[0].finished)
  assert.equal(await peer.evaluate(el => getComputedStyle(el).transform), 'none')
  await page.keyboard.down('Space')
  await page.keyboard.press('Escape')
  await page.keyboard.up('Space')
  assert.equal(await page.locator('.av-hand').count(), 0)
  assert.ok(await page.isChecked('#pair-pat'))
  await page.uncheck('#pair-pat')
  await page.click('#save')
  await page.locator('#status').filter({ hasText: '已保存' }).waitFor()
  await page.reload()
  await page.click('#pages')
  assert.ok(await page.isChecked('input[value=pat]'))
  assert.ok(!await page.isChecked('#pair-pat'))
  await ai.focus()
  await page.keyboard.down('Space')
  await page.waitForFunction(() => {
    const own = document.querySelector('main').shadowRoot.querySelector('#from-ai .av-image')
    return new DOMMatrix(getComputedStyle(own).transform).d < .35
  })
  assert.equal(await peer.evaluate(el => el.getAnimations().length), 0)
  await page.keyboard.up('Space')
  assert.equal(await peer.evaluate(el => el.getAnimations().length), 0)
  await ai.click({ button: 'right' })
  await page.locator('.av-options').waitFor()
  await page.keyboard.press('Escape')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await ai.click()
  assert.equal(await page.locator('.av-hand').count(), 0)
  assert.deepEqual(errors, [])
  await page.close()
}
