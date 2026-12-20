import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { installSlot } from './slot.mjs'
import { gif } from './pat.mjs'

// Exercise the packaged settings section across remounts. Use a second page
// on the same origin to change the revision behind a suspended draft.
export async function checkDrafts(browser) {
  const context = await browser.newContext()
  try {
    const page = await context.newPage()
    page.setDefaultTimeout(4000)
    const url = pathToFileURL('dist/avatar-studio.html').href
    await page.goto(url)
    await page.evaluate(() => document.body.replaceChildren())
    await installSlot(page)
    await page.evaluate(() => {
      let Section, attach, dispose
      const React = {
        Component: class {},
        useRef: current => ({ current }),
        useLayoutEffect: effect => { attach = effect },
        createElement(type, props) {
          if (typeof type === 'function') return type(props)
          props.ref.current = document.createElement(type)
          document.body.replaceChildren(props.ref.current)
        },
      }
      plugin.factory(() => React).apply({
        effect: fn => fn(),
        slots: {
          inject: (slot, register) => slot === 'settings.section' && register(),
          register: (_, section) => { Section = section },
        },
      })
      window.reopen = (ids, save = false) => {
        if (save) document.body.firstChild.shadowRoot.getElementById('save').click()
        dispose?.()
        const items = ids.map(id => ({ workspaceId: 'preview-' + id, title: id }))
        const catalog = Array.from({length: 45}, (_, i) => ({id:'m'+i, name:'Member '+i, createdAt:100+i}))
        const sessions = {
          projectionsBySession: { root: { values: {subagentCatalog:catalog} } },
          byId: {m2:{projectionValues:{subagentTiming:{lastTurnEndedAt:200}}}},
        }
        items[0].sessionIds = ['root']
        Section({ useWorkspaces: select => select({ items }), useSessions: select => select(sessions) })
        dispose = attach()
      }
      reopen(['project', 'personal'])
    })
    const status = text => page.locator('#status').filter({ hasText: text }).waitFor()
    const reopen = () => page.evaluate(() => reopen(['personal', 'project']))
    await status('当前工作区')
    await page.locator('#file').setInputFiles({ name: 'test.gif', mimeType: 'image/gif', buffer: gif })
    await status('预览中')
    const image = () => page.locator('#crop').evaluate(el => el.style.backgroundImage)
    const original = await image()
    await reopen()
    await status('已恢复草稿')
    assert.equal(await page.inputValue('#workspace'), 'preview-project')
    assert.match(await image(), /blob:/)
    assert.notEqual(await image(), original)
    await page.click('#undo')
    await status('已放弃修改')
    await reopen()
    await status('当前工作区')
    assert.equal(await page.inputValue('#workspace'), 'preview-personal')
    await page.locator('#diameter').press('End')
    const other = await context.newPage()
    await other.goto(url)
    await other.locator('#radius').press('Home')
    await other.click('#save')
    await other.locator('#status').filter({hasText:'已保存'}).waitFor()
    for (let i = 0; i < 2; i++) {
      await reopen()
      await status('其他窗口已更新')
      assert.ok(await page.isDisabled('#save'))
    }
    await page.click('#undo')
    await status('当前工作区')
    assert.equal(await page.inputValue('#radius'), '0')
    await page.locator('#diameter').press('End')
    await page.evaluate(() => reopen(['personal'], true))
    await status('当前工作区')
    assert.equal(await page.inputValue('#diameter'), '80')
    assert.ok(await page.isDisabled('#save'))
    await page.locator('#diameter').press('Home')
    await page.evaluate(() => reopen(['project']))
    await status('当前工作区')
    assert.equal(await page.inputValue('#diameter'), '28')
    await page.click('#teams')
    assert.equal(await page.innerText('#member-count'), '45')
    const members = page.locator('#members button')
    assert.equal(await members.count(), 0)
    await page.click('#roster summary')
    await members.first().waitFor()
    assert.equal(await members.first().locator('span').innerText(), 'Member 2')
    assert.equal(await members.nth(1).locator('span').innerText(), 'Member 44')
    const code = await members.last().locator('b').innerText()
    await page.fill('#member-filter', code.toLowerCase())
    assert.equal(await members.count(), 1)
    await page.fill('#member-filter', 'member 41')
    await members.first().click()
    assert.match(await page.innerText('#member-heading'), /Member 41/)
    await page.click('#teams')
    await page.fill('#member-filter', 'no such member')
    await page.locator('#empty').waitFor()
    await page.click('#roster summary')
    assert.ok(!await page.locator('#member-filter').isVisible())
  } finally { await context.close() }
}
