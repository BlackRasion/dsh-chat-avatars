import assert from 'node:assert/strict'

// Exercise the actual DSH rows. Hands alone or motion clipped inside one
// message must never pass as two portraits meeting.
export async function checkMeeting(page, mode) {
  const user = page.locator('[data-av-role=user] > .av-face')
  const ai = page.locator('[data-av-role=assistant] > .av-face')
  const a = await ai.boundingBox(), u = await user.boundingBox()
  const hands = page.locator('.av-five')
  const debris = page.locator('.av-five,.av-dragging,.av-ready,.av-airborne,.av-options,.av-image[popover],.av-hand')
  const images = () => page.locator('[data-av-role] > .av-face > .av-image').evaluateAll(els =>
    els.map(el => getComputedStyle(el).backgroundImage))
  const before = await images()
  if (mode === 'menu') {
    await ai.click({button:'right'})
    await page.locator('[data-action=five]').click()
  } else {
    const pull = f => page.mouse.move(u.x+u.width/2+(a.x-u.x)*f, u.y+u.height/2+(a.y-u.y)*f, {steps:4})
    if (mode === 'drag') {
      await user.hover()
      await page.mouse.down()
      await pull(1)
      await page.locator('[data-av-role=assistant] > .av-ready').waitFor()
      await page.keyboard.press('Escape')
      await page.mouse.up()
      assert.equal(await debris.count(),0)
    }
    await user.hover()
    await page.mouse.down()
    if (mode === 'pat') await page.locator('.av-hand').waitFor()
    // Release well short of the centre, even when starting in head-pat mode.
    await pull(mode === 'pat' ? .85 : 1)
    await page.locator('.av-ready').waitFor()
    assert.equal(await page.locator('.av-five,.av-hand').count(),0)
    const moving = await user.locator('.av-image').boundingBox()
    assert.ok(moving.x < (a.x+u.x)/2 && moving.x > a.x)
    await page.mouse.up()
  }
  await hands.waitFor({state:'attached'})
  const impact = await page.evaluate(() => {
    const faces = Array.from(document.querySelectorAll('.av-airborne .av-image'))
    const hit = faces[0].getAnimations()[0].effect.getTiming().duration
    for (const animation of document.getAnimations()) {
      if (!animation.effect.target.closest('.av-airborne')) continue
      animation.pause()
      animation.currentTime = hit + 24
    }
    return faces.map(el => {
      const r = el.getBoundingClientRect()
      return { x:r.x+r.width/2, y:r.y+r.height/2, above:el.matches(':popover-open') }
    })
  })
  assert.equal(impact.length,2)
  const [right,left] = impact
  assert.ok(right.above && left.above && Math.abs(right.y-left.y)<1)
  assert.ok(right.x-left.x > u.width*.85 && right.x-left.x < u.width*1.21)
  assert.ok(left.x > a.x+a.width/2 && right.x < u.x+u.width/2)
  assert.deepEqual(await images(),before)
  if (process.env.AVATAR_CAPTURE) await page.screenshot({path:'dist/meeting-'+mode+'.png'})
  await page.evaluate(() => {
    for (const anim of document.getAnimations()) if (anim.effect.target.closest('.av-airborne')) anim.play()
  })
  await hands.waitFor({state:'detached'})
  assert.equal(await debris.count(),0)
  assert.deepEqual(await user.boundingBox(),u)
  assert.deepEqual(await ai.boundingBox(),a)
  assert.deepEqual(await images(),before)
}
