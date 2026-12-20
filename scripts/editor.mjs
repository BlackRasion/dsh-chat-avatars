// Offline, using the same built file reviewers open.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export async function checkEditor(browser, video) {
  const context = await browser.newContext({ viewport: { width: 1000, height: 720 } })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  const url = pathToFileURL(resolve('dist/avatar-studio.html')).href
  const status = text => page.locator('#status').filter({ hasText: text }).waitFor({ timeout: 90000 })
  const upload = file => page.locator('#file').setInputFiles(file)
  const crop = page.locator('#crop')
  const image = () => crop.evaluate(el => el.style.backgroundImage)
  const save = async () => {
    await page.click('#save')
    await status('已保存')
  }
  await page.goto(url)
  await status('当前工作区')
  const initial = await image()
  await page.selectOption('#collection', 'radio')
  assert.equal(await page.locator('#gallery [aria-pressed=false]').count(), 6)
  await page.locator('#gallery button').first().click()
  await page.click('#undo')
  assert.equal(await page.inputValue('#collection'), 'landscape')
  assert.equal(await page.locator('#gallery [aria-pressed=true]').count(), 1)
  assert.equal(await image(), initial)
  const shape = () => page.locator('article i').evaluateAll(icons =>
    icons.map(i => [getComputedStyle(i).width, getComputedStyle(i).borderRadius]))
  assert.deepEqual(await shape(), Array(3).fill(['28px', '50%']))
  await crop.hover()
  await page.mouse.down()
  assert.equal(await crop.evaluate(el => getComputedStyle(el, '::after').content), 'none')
  await page.mouse.up()
  await page.mouse.wheel(0, -100)
  await page.locator('#scale').filter({ hasText: '111%' }).waitFor()
  await page.mouse.wheel(0, 100)
  await page.locator('#scale').filter({ hasText: '100%' }).waitFor()
  await page.locator('#diameter').press('End')
  await page.locator('#radius').press('Home')
  assert.deepEqual(await shape(), Array(3).fill(['80px', '0%']))
  const bounds = await page.locator('#save').boundingBox()
  assert.ok(bounds.y + bounds.height <= 720)
  await upload({ name: 'broken.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('invalid') })
  await status('无法读取')
  assert.equal(await image(), initial)
  const png = await page.locator('article').screenshot()
  await upload({ name: 'portrait.png', mimeType: 'image/png', buffer: png })
  await status('预览中')
  assert.match(await image(), /blob:/)
  await page.click('#plus')
  await crop.press('ArrowRight')
  const position = await crop.evaluate(el => el.style.backgroundPosition)
  assert.notEqual(position, '50% 50%')
  await save()
  await page.reload()
  await status('当前工作区')
  assert.equal(await crop.evaluate(el => el.style.backgroundPosition), position)
  assert.deepEqual(await shape(), Array(3).fill(['80px', '0%']))
  await page.selectOption('#workspace', { index: 1 })
  await page.waitForFunction(first => document.querySelector('main').shadowRoot.getElementById('crop').style.backgroundImage === first, initial)
  assert.deepEqual(await shape(), Array(3).fill(['28px', '50%']))
  await page.click('#theme')
  await page.setViewportSize({ width: 360, height: 740 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360)
  await page.locator('#gallery button').last().click()
  await page.click('#undo')
  assert.equal(await image(), initial)
  const other = await page.context().newPage()
  await other.goto(url)
  await other.locator('#status').filter({ hasText: '当前工作区' }).waitFor()
  await other.locator('#gallery button').last().click()
  await page.selectOption('#workspace', { index: 0 })
  await page.locator('#crop[style*="blob:"]').waitFor()
  await page.click('#undo')
  await status('已撤销')
  assert.equal(await image(), initial)
  await other.click('#save')
  await other.locator('#status').filter({ hasText: '其他窗口已更新' }).waitFor()
  assert.equal(await other.locator('#save').isDisabled(), true)
  await other.getByText('放弃并刷新',{exact:true}).click()
  await other.locator('#status').filter({hasText:'当前工作区'}).waitFor()
  assert.equal(await other.locator('#crop').evaluate(el => el.style.backgroundImage), initial)
  await other.close()
  if (video) {
    await page.locator('nav button').last().click()
    await upload(video)
    await status('选好片段')
    await page.click('#convert')
    await page.click('#cancel')
    await status('已取消')
    await upload(video)
    await status('选好片段')
    await page.click('#convert')
    await status('循环已生成')
    await save()
    const info = await crop.evaluate(async el => {
      const blob = await (await fetch(el.style.backgroundImage.split('"')[1])).blob()
      const decoder = new ImageDecoder({ data: await blob.arrayBuffer(), type: blob.type })
      await decoder.tracks.ready
      const track = decoder.tracks.selectedTrack
      const { image } = await decoder.decode({ frameIndex: track.frameCount - 1 })
      const result = [track.frameCount, image.displayWidth, image.timestamp + image.duration, track.repetitionCount]
      image.close()
      decoder.close()
      return result
    })
    assert.deepEqual(info, [225, 96, 15000000, Infinity])
  }
  assert.deepEqual(errors, [])
  await context.close()
}

export async function checkRecovery(browser) {
  const page = await browser.newPage()
  page.setDefaultTimeout(5000)
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open
    IDBFactory.prototype.open = function (...args) {
      IDBFactory.prototype.open = open
      throw new DOMException('blocked','SecurityError')
    }
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      IDBObjectStore.prototype.put = put
      throw new DOMException('full','QuotaExceededError')
    }
    window.BroadcastChannel = class {
      constructor() { throw new DOMException('blocked','SecurityError') }
    }
  })
  await page.goto(pathToFileURL(resolve('dist/avatar-studio.html')).href)
  await page.getByText('重试读取',{exact:true}).click()
  await page.locator('#gallery button').last().click()
  const picture = () => page.locator('#crop').evaluate(el=>el.style.backgroundImage)
  const chosen = await picture()
  await page.click('#save')
  await page.locator('#status').filter({hasText:'存储空间不足'}).waitFor()
  assert.equal(await picture(),chosen)
  await page.click('#save')
  await page.locator('#status').filter({hasText:'已保存到当前工作区'}).waitFor()
  await page.reload()
  await page.getByText('重试读取',{exact:true}).click()
  await page.locator('#status').filter({hasText:'当前工作区'}).waitFor()
  assert.equal(await picture(),chosen)
  await page.close()
}
