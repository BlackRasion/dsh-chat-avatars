import assert from 'node:assert/strict'

// Measure the signal entering the output, not just calls to source.start().
async function monitor(page) {
  await page.evaluate(() => {
    window.chimes = []
    const connect = AudioNode.prototype.connect
    const meters = new WeakMap()
    AudioNode.prototype.connect = function (output, ...args) {
      if (this instanceof AudioBufferSourceNode) meters.set(output, this)
      if (!meters.has(this) || !(output instanceof AudioDestinationNode)) return connect.call(this, output, ...args)
      const meter = this.context.createAnalyser()
      meter.fftSize = 32768
      connect.call(this, meter)
      connect.call(meter, output)
      const entry = { hidden: document.hidden }
      chimes.push(entry)
      meters.get(this).addEventListener('ended', () => {
        const data = new Float32Array(meter.fftSize)
        meter.getFloatTimeDomainData(data)
        entry.peak = Math.max(...data)
      }, { once: true })
      return output
    }
  })
}

export async function checkChime(page, input) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: false })
  const { windowId } = await cdp.send('Browser.getWindowForTarget')
  const resize = windowState => cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState } })
  await monitor(page)
  await input.fill('Background completion')
  await input.press('Enter')
  await page.locator('[data-av-activity=thinking]').waitFor({ state: 'attached' })
  await resize('minimized')
  assert.equal((await cdp.send('Browser.getWindowBounds', {windowId})).bounds.windowState, 'minimized')
  // Headless Chrome can report a minimized window as still visible.
  await page.evaluate(() => {
    if (!document.hidden) {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true })
      document.dispatchEvent(new Event('visibilitychange'))
    }
  })
  await page.waitForFunction(() => window.chimes[0]?.peak != null, null, {polling:100})
  const [first] = await page.evaluate(() => chimes)
  assert.ok(first.hidden && first.peak > .001, JSON.stringify(first))
  await page.evaluate(() => {
    if (Object.hasOwn(document, 'hidden')) {
      delete document.hidden
      document.dispatchEvent(new Event('visibilitychange'))
    }
  })
  await resize('normal')
  await page.bringToFront()
  await page.locator('.av-live').waitFor({ state: 'detached' })
  assert.equal(await page.evaluate(() => chimes.length), 1)
  await cdp.detach()
}

// Both tabs have a user gesture and observe the same live turn.
export async function checkSharedChime(page, input) {
  const other = await page.context().newPage()
  other.setDefaultTimeout(12000)
  try {
    await other.goto(page.url())
    const session = tab => tab.locator('[data-conversation-session][data-av-pat]').getAttribute('data-conversation-session')
    assert.equal(await session(other), await session(page))
    await other.locator('button.av-launch').click()
    await other.locator('#close').click()
    await monitor(other)
    await page.bringToFront()
    await page.evaluate(() => { chimes.length = 0 })
    await input.fill('Shared completion')
    await input.press('Enter')
    const tabs = [page, other]
    for (const tab of tabs) await tab.locator('[data-av-activity=thinking]').waitFor({state: 'attached'})
    for (const tab of tabs) {
      await tab.locator('[data-av-outcome=completed]').waitFor({state: 'attached'})
      await tab.locator('.av-live').waitFor({state: 'detached'})
    }
    const sounds = (await Promise.all(tabs.map(tab => tab.evaluate(() => chimes)))).flat()
    assert.equal(sounds.length, 1)
    assert.ok(sounds[0].peak > .001, JSON.stringify(sounds))
  } finally {
    await other.close()
  }
}
