import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

export async function firstUse(browser) {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(5000)
  const demo = pathToFileURL('dist/avatar-studio.html')
  demo.searchParams.set('lang','en')
  await page.goto(demo.href)
  await page.locator('header .logo').evaluate(img => img.decode())
  const click = id => page.locator('#'+id).click()
  const picture = () => page.locator('#crop').evaluate(el=>el.style.backgroundImage)
  await page.setViewportSize({width:320,height:540})
  await page.getByRole('button',{name:'Try a high five'}).click()
  await page.locator('#scene .av-five').waitFor({state:'attached'})
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  assert.ok(await page.locator('#scene').evaluate(el => {
    const rect = el.getBoundingClientRect()
    return rect.top >= 0 && rect.bottom <= innerHeight && el.querySelectorAll('.av-airborne').length === 2
  }))
  await page.setViewportSize({width:1060,height:800})
  assert.ok(await page.locator('#save').isDisabled())
  assert.ok(await page.isChecked('#sound-on'))
  assert.ok(await page.locator('#sound-groups').isVisible())
  assert.ok(!await page.isChecked('#handoff-sound'))
  await click('personal')
  await page.getByRole('button',{name:/Try a set/}).press('Enter')
  assert.equal(await page.locator('[data-set=whale]').getAttribute('aria-pressed'), 'true')
  assert.ok(await page.isChecked('#team-lead'))
  await page.locator('[data-set=whale]').click()
  assert.ok(await page.locator('#save').isDisabled())
  await page.locator('[data-set=radio]').press('Space')
  await page.locator('#status[data-dirty]').waitFor()
  await click('personal')
  await page.selectOption('#collection', 'forest')
  await page.getByRole('button',{name:'Fox',exact:true}).press('Enter')
  const fox = await picture()
  assert.match(fox,/image\/webp/)
  await page.click('[data-role=assistant]')
  await page.selectOption('#collection','bloom')
  await page.getByRole('button',{name:'Peony',exact:true}).click()
  const peony = await picture()
  assert.notEqual(fox, peony)
  await click('pages')
  assert.equal(await page.locator('#indicator').innerText(),'Thinking')
  await page.click('[data-kind=echo]')
  await click('teams')
  await page.click('[data-set=tide]')
  await page.locator('#agent').press('End')
  await click('save')
  await page.getByText('Saved to this workspace',{exact:true}).waitFor()
  await page.reload()
  await page.getByText('Current workspace',{exact:true}).waitFor()
  assert.equal(await page.locator('#discover').isVisible(), false)
  assert.equal(await picture(),fox)
  await page.click('[data-role=assistant]')
  assert.equal(await picture(),peony)
  await click('theme')
  for (const width of [320,360,540,740,768,775,820,1024]) {
    await page.setViewportSize({width,height:740})
    for (const section of ['teams','pages','personal']) {
      await click(section)
      if (section === 'teams') {
        // A checkmark can cover a label even when the page has no overflow.
        const clear = await page.locator('#packs [aria-pressed=true]').evaluate(button => {
          const mark = getComputedStyle(button,'::after')
          const range = document.createRange()
          range.selectNodeContents(button.lastChild)
          const top = button.getBoundingClientRect().top + button.clientTop
          return top + parseFloat(mark.top) + parseFloat(mark.height) <= range.getBoundingClientRect().top
        })
        assert.ok(clear, 'Team selection mark at ' + width + 'px')
      }
      if (section === 'pages') {
        const inset = await page.locator('#scene').evaluate(scene => {
          const box = selector => scene.querySelector(selector).getBoundingClientRect()
          return [box('#from-me').right - box('#from-me button').right,
            box('#from-ai button').left - box('#from-ai').left]
        })
        assert.deepEqual(inset,[0,0])
        assert.ok(await page.locator('#acts button').evaluateAll(buttons =>
          buttons.every(el => el.scrollWidth <= el.clientWidth + 1)), 'Action labels at ' + width + 'px')
      }
      const report = await page.evaluate(() => {
        const root = document.querySelector('main').shadowRoot
        return {
          untranslated: root.textContent.match(/[\u4e00-\u9fff]+/g),
          overflow: document.documentElement.scrollWidth - innerWidth,
        }
      })
      assert.deepEqual(report,{untranslated:null,overflow:0},JSON.stringify({width,section,report}))
    }
  }
  await click('undo')
  await page.getByText('Last save undone',{exact:true}).waitFor()
  assert.notEqual(await picture(),peony)
  assert.deepEqual(errors,[])
  await page.close()
}
