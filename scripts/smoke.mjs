import { dispatch } from './dispatch.mjs'
import { checkMeeting } from './high-five.mjs'
import { checkLibrary } from './library.mjs'
import { checkChime, checkSharedChime } from './chime.mjs'
import { checkLive } from "./live-check.mjs"
import { checkDrafts } from './drafts.mjs'
import { checkEnsemble } from './ensemble.mjs'
import { packedProfile, checkRecords, checkListing } from './package-check.mjs'
import { records } from './records.mjs'
// Isolated real DSH Web, local Messages stream, no external inference.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright'
import { checkMotion } from './motion.mjs'
import { checkPat } from './pat.mjs'
import { firstUse } from './first-use.mjs'
import { checkEditor, checkRecovery } from './editor.mjs'
import { checkTeam } from './team.mjs'
import { lifecycle, longSession } from './lifecycle.mjs'

let failNextTurn = false
async function reply(req, res) {
  req.resume()
  if (!req.url.endsWith('/messages')) return res.end('{"data":[]}')
  if (failNextTurn) {
    res.writeHead(400, { 'content-type': 'application/json' })
    return res.end(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'Fixture error' } }))
  }
  return stream(res, [
    {type:'thinking', value:'Consider', pause:2500},
    {type:'text', value:'Hello from Avatar Studio.', pause:150},
  ])
}

let sequence = 0
async function stream(res, blocks) {
  const id = ++sequence
  res.writeHead(200, { 'content-type': 'text/event-stream' })
  const send = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`)
  send('message_start', { message: {
    id: 'msg_' + id, type: 'message', role: 'assistant', model: 'deepseek-flash',
    content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 12, output_tokens: 0 },
  } })
  for (const [index, {type, name, value, pause}] of blocks.entries()) {
    const tool = type === 'tool_use'
    const start = tool ? {type, name, id:`call_${id}_${index}`, input:{}} : {type, [type]:''}
    const delta = tool ? {type:'input_json_delta', partial_json:JSON.stringify(value)} : {type:type+'_delta', [type]:value}
    send('content_block_start', {index, content_block:start})
    send('content_block_delta', {index, delta})
    if (pause) await delay(pause)
    send('content_block_stop', {index})
  }
  const reason = blocks.some(block => block.type === 'tool_use') ? 'tool_use' : 'end_turn'
  send('message_delta', { delta: { stop_reason: reason, stop_sequence: null }, usage: { output_tokens: 9 } })
  send('message_stop', {})
  res.end()
}

async function openWorkspace(browser, url) {
  const context = await browser.newContext({ locale: 'en-US' })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const text = label => page.getByText(label, { exact: true }).first()
  const wait = selector => page.locator(selector).first().waitFor({ state: 'attached' })
  const roles = () => page.locator('[data-av-role]').evaluateAll(rows => rows.map(el => el.dataset.avRole))
  page.setDefaultTimeout(12000)
  await page.goto(url)
  await text('Continue').click()
  await wait('style[data-avatar-studio]')
  const input = page.locator('[contenteditable=true]').first()
  await text('Choose workspace').or(input).first().waitFor()
  if (await text('Choose workspace').isVisible()) {
    await text('Choose workspace').click()
    await text('Demo').dblclick()
    await text('Open').click()
  }
  return {context, page, text, wait, roles, input, errors}
}

async function check(browser, url) {
  const { context, page, text, wait, roles, input, errors } = await openWorkspace(browser, url)
  await input.fill('Avatar check')
  assert.deepEqual(await roles(), [])
  await input.press('Enter')
  await wait('[data-av-activity=thinking]')
  await wait('.av-launch[data-phase=thinking]')
  await page.locator("[data-composer-seat] .av-live [data-phase=thinking]").waitFor()
  const early = page.locator('.av-working [data-who=assistant]')
  await early.waitFor()
  assert.equal(await page.locator('.av-caption:visible').count(), 1)
  assert.equal(await page.locator('.av-live .av-caption:visible').innerText(), 'Thinking')
  if (process.env.AVATAR_CAPTURE) await page.screenshot({path:"dist/live-dsh.png"})
  await early.click()
  await early.locator('.av-hand').waitFor()
  assert.equal(await page.locator('.av-options').count(),0)
  await early.click({button:'right'})
  await page.click('[data-action=duet]')
  assert.equal(await page.locator('[data-av-role=user] > [data-who=user] .av-note').count(), 2)
  assert.equal(await early.locator('.av-note').count(), 2)
  await page.keyboard.press('Escape')
  await page.locator('[data-who=user]').click({button:'right'})
  await page.click('[data-action=visit]')
  await wait('.av-guest')
  await page.keyboard.press('Escape')
  assert.deepEqual(await roles(), ['user'])
  await page.locator(".av-live [data-phase=writing]").waitFor()
  await wait('[data-av-role=assistant]')
  assert.equal(await early.count(), 0)
  await wait('[data-av-activity=idle][data-av-outcome=completed]')
  await wait('.av-launch[data-phase=completed]')
  await page.locator(".av-live .av-seal").waitFor()
  assert.deepEqual(await roles(), ['user', 'assistant'])
  await page.locator('[data-who=user]').click({button:'right'})
  await text('Snuggle').click()
  await wait('.av-guest')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.av-guest').count(), 0)
  await page.locator('[data-who=user]').click({button:'right'})
  await page.locator('[data-action=tap] svg').click()
  assert.deepEqual(await page.locator('[data-av-role] > .av-face .av-image').evaluateAll(images =>
    images.map(image => image.getAnimations().length > 0)), [true, false])
  await page.keyboard.press('Escape')
  const openEditor = () => page.locator('button.av-launch').click()
  const userStyle = () => page.locator('[data-av-role=user]').first().evaluate(el =>
    getComputedStyle(el.querySelector('.av-image')).backgroundImage)
  const original = await userStyle()
  assert.match(original, /svg/)
  await openEditor()
  await page.locator('#gallery button').nth(2).waitFor()
  const modal = page.locator('dialog.av-dialog')
  assert.equal(await modal.locator('#workspace').isVisible(), false)
  const outside = () => page.mouse.click(2, 2)
  await page.locator('#crop').hover()
  await page.mouse.down()
  await page.mouse.move(2, 2)
  await page.mouse.up()
  assert.ok(await modal.isVisible())
  await outside()
  await modal.waitFor({state:'detached'})
  await openEditor()
  await page.locator('#gallery button').nth(2).click()
  await outside()
  await text('Keep editing').click()
  await page.keyboard.press('Escape')
  await page.getByText('Keep editing', { exact: true }).click()
  assert.equal(await page.locator('#gallery button').nth(2).getAttribute('aria-pressed'), 'true')
  const png = await page.locator('#crop').screenshot()
  await page.locator('#file').setInputFiles({ name: 'face.png', mimeType: 'image/png', buffer: png })
  await page.locator('#crop[style*="blob:"]').waitFor()
  await page.locator('#diameter').press('End')
  await page.locator('#radius').press('Home')
  const checkShape = async (width, radius) => {
    const shapes = await page.locator('[data-av-role]').evaluateAll(rows => rows.map(row => {
      const icon = getComputedStyle(row.querySelector('.av-face'))
      return [icon.width, icon.borderRadius]
    }))
    assert.deepEqual(shapes, [[width, radius], [width, radius]])
  }
  await page.locator('#save').click()
  await text('Saved to this workspace').waitFor()
  await page.locator('#close').click()
  await page.waitForFunction(before => getComputedStyle(document.querySelector('[data-av-role=user] .av-image')).backgroundImage !== before, original)
  await checkShape('80px', '0%')
  const custom = await userStyle()
  assert.match(custom, /blob:/)
  await page.reload()
  await wait('[data-av-role=assistant]')
  assert.deepEqual(await roles(), ['user', 'assistant'])
  await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-av-role=user] .av-image')).backgroundImage.includes('blob:'))
  await wait('.av-launch[data-phase=idle]')
  await checkMeeting(page, 'drag')
  await page.locator('[data-who=assistant]').press('Enter')
  await text('Edit avatar').click()
  await wait('nav button[data-role=assistant][aria-pressed=true]')
  await page.locator('#undo').click()
  await text('Last save undone').waitFor()
  await page.locator('#close').click()
  await page.waitForFunction(before => getComputedStyle(document.querySelector('[data-av-role=user] .av-image')).backgroundImage === before, original)
  await checkShape('28px', '50%')
  await openEditor()
  await page.locator('#pages').click()
  await page.locator('#sound-on').check()
  await page.locator('#pat-sound').uncheck()
  await page.locator('input[value=pat]').check()
  await page.locator('#save').click()
  await text('Saved to this workspace').waitFor()
  await page.locator('#close').click()
  await wait('[data-av-pat]')
  await page.evaluate(() => {
    window.avatarNotes = []
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.avatarNotes.push(Math.round(this.buffer.duration * 1000))
      return start.apply(this, args)
    }
  })
  const ai = page.locator('[data-who=assistant]')
  await ai.click({ button: 'right' })
  await page.locator('[data-action=duet]').click()
  await wait('.av-note')
  assert.equal(await page.locator('.av-note').count(), 4)
  assert.equal(await page.evaluate(() => window.avatarNotes.length), 4)
  await page.keyboard.press('Escape')
  await checkMeeting(page, 'menu')
  await checkMeeting(page, 'pat')
  assert.deepEqual(await page.evaluate(() => window.avatarNotes.slice(4)), [118, 118])
  await ai.hover()
  await page.mouse.down()
  await wait('.av-hand')
  await page.mouse.up()
  await page.locator('.av-hand').waitFor({ state: 'detached' })
  assert.equal(await page.locator('.av-options').count(), 0)
  assert.equal(await page.evaluate(() => window.avatarNotes.length), 6)
  await checkChime(page, input)
  await checkSharedChime(page, input)
  await openEditor()
  await page.locator('#pages').click()
  await page.locator('#actions-on').uncheck()
  await page.locator('#live-on').uncheck()
  await page.locator('#save').click()
  await text('Saved to this workspace').waitFor()
  await page.locator('#close').click()
  await wait('[data-av-quiet]')
  await page.locator('[data-who=user]').last().click()
  assert.equal(await page.locator('.av-options button').count(), 1)
  await page.keyboard.press('Escape')
  failNextTurn = true
  await input.fill('Failure check')
  await input.press('Enter')
  await wait('[data-av-outcome=error]')
  await wait('.av-launch[data-phase=error]')
  assert.ok(await page.locator('.av-launch .av-caption').isVisible())
  assert.equal(await page.locator('.av-live').count(), 0)
  assert.deepEqual(await roles(), ['user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user'])
  await text('New Session').click()
  await page.locator('[data-av-role]').first().waitFor({ state: 'detached' })
  assert.deepEqual(await roles(), [])
  assert.equal(await page.locator('[data-av-outcome]').count(), 0)
  await page.locator('button[data-signed-out]').click()
  await text('Settings').click()
  await text('Avatar Studio').click()
  await text('Current workspace').waitFor()
  await page.locator('#theme').click()
  await page.locator('article [data-face=user]').first().waitFor()
  await page.locator('#teams').click()
  await page.locator('[data-set=tide]').click()
  await text('General').click()
  await page.locator('#teams').waitFor({ state: 'detached' })
  await text('Avatar Studio').click()
  await text('Draft restored · Unsaved').waitFor()
  assert.equal(await page.locator('#teams').getAttribute('aria-pressed'), 'true')
  assert.equal(await page.locator('[data-set=tide]').getAttribute('aria-pressed'), 'true')
  await page.locator('#save').click()
  await text('Saved to this workspace').waitFor()
  assert.deepEqual(errors, [])
}

const home = mkdtempSync(join(tmpdir(), 'avatar-smoke-'))
const team = process.argv.includes('--team') ? dispatch(stream) : null
const mock = createServer(team?.reply ?? reply)
let host, browser
try {
  mkdirSync(join(home, 'Demo'))
  mock.listen(0, '127.0.0.1')
  await once(mock, 'listening')
  const options = {
    cwd: home,
    env: {
      HOME: home, npm_config_offline: 'true', NO_UPDATE_NOTIFIER: '1', PATH: process.env.PATH, LANG: 'en_US.UTF-8',
      DEEPSEEK_API_KEY: 'local-fixture', DEEPSEEK_BASE_URL: 'http://127.0.0.1:' + mock.address().port,
    },
  }
  const packed = process.argv.includes('--package')
  const remove = packed ? packedProfile(home, options) : null
  const fixture = packed ? records(home) : null
  if (!packed) execFileSync('dsh', ['plugin', '--profile', 'web', 'add', 'link:' + process.cwd()], options)
  async function start() {
    host = spawn('dsh', ['web', '--host', '127.0.0.1', '--port', '0', '--no-open'], options)
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(Error('DSH startup timeout')), 30000)
      timeout.unref()
      host.once('error', reject)
      host.once('exit', code => reject(Error('DSH exited ' + code)))
      for (const stream of [host.stdout, host.stderr]) {
        stream.on('data', chunk => {
          const match = chunk.toString().match(/http:\/\/127\.0\.0\.1:\d+\/\?token=\S+/)
          if (match) resolve(match[0])
        })
      }
    })
  }
  if (team) writeFileSync(join(home, '.dsh/profiles/web/cordis.patch.yml'),
    '- id: subagent\n  config:\n    maxActiveSubagents: 12\n')
  const url = await start()
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  if (team) await team.check(await openWorkspace(browser, url))
  else if (packed) {
    await checkRecords(browser, url, fixture)
    await checkListing(browser, url)
    await stop()
    remove()
    const clean = await browser.newPage({locale:'en-US'})
    await clean.goto(await start())
    const enter = clean.getByText('Continue', { exact: true })
    const session = clean.getByText(/^(Original report|Fork report|Untitled)$/).first()
    await enter.or(session).first().waitFor()
    if (await enter.isVisible()) await enter.click()
    await session.click()
    await clean.locator('[data-turn-trigger]').first().waitFor()
    assert.equal(await clean.locator('style[data-avatar-studio],.av-launch,[data-av-role]').count(),0)
  } else {
    await checkEditor(browser, process.env.AVATAR_TEST_VIDEO)
    await checkRecovery(browser)
    await checkLibrary(browser)
    await checkDrafts(browser)
    await firstUse(browser)
    await checkMotion(browser)
    await checkPat(browser)
    await checkTeam(browser)
    await checkEnsemble(browser)
    await checkLive(browser)
    await lifecycle(browser)
    await longSession(browser)
    await check(browser, url)
  }
  console.log('DSH Web smoke passed')
} finally {
  await browser?.close()
  await stop()
  mock.closeAllConnections()
  mock.close()
  rmSync(home, { recursive: true, force: true })
}

async function stop() {
  if (host?.pid && host.exitCode === null && host.signalCode === null) {
    const stopped = once(host, 'exit')
    host.kill()
    await stopped
  }
}
