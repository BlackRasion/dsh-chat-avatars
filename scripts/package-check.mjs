import { gif } from './pat.mjs'

import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export function packedProfile(home, options) {
  const [info] = JSON.parse(execFileSync('npm', [
    'pack', '--json', '--offline', '--ignore-scripts', '--pack-destination', home,
  ], {env:{...process.env,npm_config_cache:join(home,'cache')},encoding:'utf8'}))
  assert.deepEqual(info.files.map(f=>f.path).sort(), [
    'LICENSE','README.md','cordis.patch.yml','dist/client.js','docs/guide.md','docs/guide.zh.md',
    'icon.svg','index.js','locale/en.json','locale/zh.json','package.json',
  ])
  const profile = join(home,'.dsh','profiles','web')
  const installed = join(profile,'node_modules',info.name)
  const plugin = (...args) => execFileSync('dsh',['plugin','--profile','web',...args],options)
  plugin('add','file:' + join(home, info.filename))
  assert.deepEqual(readFileSync(join(installed,'dist/client.js')),readFileSync('dist/client.js'))
  return () => {
    plugin('remove',info.name)
    const manifest = JSON.parse(readFileSync(join(profile,'package.json'),'utf8'))
    assert.ok(!manifest.dependencies?.[info.name])
    assert.ok(!manifest.dsh?.profile?.bundles?.includes(info.name))
    assert.ok(!existsSync(installed))
  }
}

export async function checkRecords(browser, url, {parent,fork,long}) {
  const page = await browser.newPage({locale:'en-US'})
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.setDefaultTimeout(12000)
  await page.goto(url)
  await page.getByText('Continue',{exact:true}).click()
  const untitled = page.getByText('Untitled',{exact:true})
  await untitled.nth(2).waitFor()
  const opened = new Set()
  let configured = false
  const custom = 'MYJF1'
  const standard = 'MYJF2'
  for (const i of [0,1,2]) {
    await untitled.first().click()
    // A hover card can repeat the old title. Wait for a new conversation,
    // not whichever message was still mounted when the click returned.
    await page.mouse.move(0, 0)
    const pending = [parent, fork, long].filter(id => !opened.has(id))
    const root = page.locator(pending.map(id => '[data-conversation-session="' + id + '"]:visible').join(','))
    await root.locator('[data-turn-trigger]:visible').first().waitFor({timeout:30000})
    const id = await root.getAttribute('data-conversation-session')
    // Use the colliding forest portraits for this identity fixture. Both
    // built-in animations and custom uploads can have blob: URLs.
    if (!configured) {
      await page.locator('.av-launch').first().click()
      await page.locator('#teams').click()
      await page.locator('[data-set=forest]').click()
      await page.locator('#save').click()
      await page.getByText('Saved to this workspace',{exact:true}).waitFor()
      await page.locator('#close').click()
      configured = true
    }
    opened.add(id)
    await untitled.nth(2-i).waitFor({state:'detached'})
    if (id === long) continue
    const rows = root.locator('[data-chat-flow-kind=turn-trigger]')
    const last = id === fork ? 2 : 1
    await rows.nth(last).waitFor()
    await rows.first().locator('.av-member').waitFor()
    assert.equal(await rows.nth(1).locator('.av-member').count(), 0)
    if (id === fork) {
      await rows.nth(last).locator('.av-member').waitFor()
      assert.deepEqual(await rows.locator('.av-member').evaluateAll(els => els.map(el => el.dataset.mark)), [custom, standard])
    } else {
      // Before the fork loads, only one member may be known.
      assert.match(await rows.first().locator('.av-member').getAttribute('data-mark'), /^MYJF1?$/)
    }
  }
  assert.deepEqual(opened,new Set([parent,fork,long]))
  if (!await page.locator('[data-conversation-session="'+fork+'"]').count()) {
    await page.getByText('Fork report',{exact:true}).first().click()
  }
  const faces = page.locator('[data-conversation-session="'+fork+'"] .av-member')
  await faces.nth(1).waitFor()
  if (process.env.AVATAR_CHECK_READING) {
    await page.mouse.move(0, 0)
    await page.evaluate(() => document.fonts.ready)
    await faces.first().evaluate(async face => {
      const root = face.closest('[data-conversation-session]')
      const buttons = () => [...root.querySelectorAll('.av-member')]
      const layout = () => JSON.stringify(buttons().map(el => el.getBoundingClientRect()))
      const frame = () => new Promise(requestAnimationFrame)
      await frame()
      await frame()
      const baseline = layout()
      const start = performance.now()
      do {
        await frame()
        if (layout() !== baseline) throw Error('Member avatars moved during idle reading')
        if (buttons().some(el => el.getAnimations({subtree:true}).length) ||
            root.querySelector('.av-cue,.av-hand,.av-options,.av-guest')) {
          throw Error('Unexpected avatar activity during idle reading')
        }
      } while (performance.now() - start < 30000)
    })
    console.log('30s idle member check passed')
  }
  if (process.env.AVATAR_CAPTURE) {
    await page.mouse.move(0,0)
    await page.evaluate(() => document.fonts.ready)
    await page.locator('[data-conversation-session="'+fork+'"]').screenshot({ path:'dist/showcase/dsh-fork.png' })
  }
  await page.locator('.av-launch').click()
  await page.locator('#teams').click()
  const titles = await page.locator('#members button').evaluateAll(els=>els.map(el=>el.title))
  assert.deepEqual(titles.sort(),[custom,standard].map(code=>'researcher · '+code).sort())
  await page.locator('#close').click()
  await faces.first().click({button:'right'})
  assert.deepEqual(await page.locator('.av-options button').evaluateAll(items =>
    items.map(el => el.dataset.action)), ['pat','wave','relay','edit'])
  await page.locator('[data-action=wave]').click()
  await faces.nth(1).locator('.av-cue').waitFor({state:'attached'})
  await page.keyboard.press('Escape')
  await faces.first().click({button:'right'})
  await page.locator('[data-action=relay]').click()
  await page.locator('.av-launch .av-cue').waitFor({state:'attached'})
  await faces.first().click()
  await faces.first().locator('.av-hand').waitFor()
  await faces.first().press('Enter')
  await page.locator('[data-action=edit]').click()
  await page.locator('#file').setInputFiles({name:'face.gif',mimeType:'image/gif',buffer:gif})
  await page.locator('#save').click()
  await page.getByText('Saved to this workspace',{exact:true}).waitFor()
  await page.locator('#close').click()
  for (const reload of [false,true]) {
    if (reload) await page.reload()
    await page.locator('.av-member .av-image[style*="blob:"]').first().waitFor()
    assert.match(await faces.first().locator('.av-image').getAttribute('style'), /blob:/)
    assert.doesNotMatch(await faces.nth(1).locator('.av-image').getAttribute('style'), /blob:/)
  }
  const history = page.locator('[data-conversation-session="'+long+'"]')
  await page.getByText('Long report',{exact:true}).first().click()
  // DSH windows its history. Check mounted cards after a scroll through
  // multiple windows instead of assuming 2,000 simultaneous DOM nodes.
  const live = history.locator('.av-member:visible')
  await live.first().waitFor({timeout:30000})
  await history.locator('.av-member .av-image[style*="blob:"]:visible').first().waitFor()
  const checkWindow = async () => {
    const items = await live.evaluateAll(buttons => buttons.map(button => ({
      code:button.dataset.mark,
      blob:button.firstElementChild.style.backgroundImage.includes('blob:'),

    })))
    assert.deepEqual(new Set(items.map(i=>i.code)), new Set([custom,standard]))
    for (const item of items) assert.equal(item.blob, item.code===custom)
  }
  await checkWindow()
  // Scroll the host's actual history pane. DSH may retain offscreen rows.
  const panel = await live.first().evaluateHandle(button => {
    let el = button.parentElement
    while (el && !(el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY))) {
      el = el.parentElement
    }
    if (!el) throw Error('Missing history scroller')
    return el
  })
  const initial = await panel.evaluate(el => el.scrollTop)
  await panel.evaluate(el => el.scrollBy(0, el.scrollTop > 900 ? -850 : 850))
  await page.waitForFunction(({el,start}) => Math.abs(el.scrollTop-start)>400, {el:panel,start:initial})
  await page.waitForFunction(el => {
    const bounds = el.getBoundingClientRect()
    return [...el.querySelectorAll('.av-member')].some(button => {
      const rect = button.getBoundingClientRect()
      return rect.height && rect.top >= bounds.top && rect.bottom <= bounds.bottom
    })
  },panel)
  await checkWindow()
  assert.deepEqual(errors,[])
  await page.close()
}

// Check DSH's own inventory rather than rendering a look-alike plugin card.
export async function checkListing(browser, url) {
  const svg = readFileSync('icon.svg','base64')
  for (const [lang, enter, plugins] of [['zh','继续','插件'], ['en','Continue','Plugins']]) {
    const {meta} = JSON.parse(readFileSync('locale/'+lang+'.json','utf8'))
    const page = await browser.newPage({locale:lang==='zh'?'zh-CN':'en-US',viewport:{width:1280,height:830},deviceScaleFactor:2})
    page.setDefaultTimeout(18000)
    await page.goto(url)
    const onboarding = page.getByText(enter,{exact:true}).first()
    const sidebar = page.getByText(plugins,{exact:true}).first()
    await onboarding.or(sidebar).first().waitFor()
    if (await onboarding.isVisible()) await onboarding.click()
    await sidebar.click()
    const card = page.getByText(meta.description,{exact:true}).locator('xpath=ancestor::*[.//img][1]')
    await card.getByText(meta.title,{exact:true}).waitFor()
    const icon = card.locator('img').first()
    await icon.evaluate(img=>img.decode())
    assert.equal(await icon.getAttribute('src'),'data:image/svg+xml;base64,'+svg)
    if (process.env.AVATAR_CAPTURE) {
      await card.screenshot({path:'dist/showcase/'+lang+'-listing.png'})
      await page.screenshot({path:'dist/showcase/'+lang+'-plugins.png'})
    }
    await page.close()
  }
}
