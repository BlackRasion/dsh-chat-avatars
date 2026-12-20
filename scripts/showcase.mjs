// Record only the offline demo. No account, real workspace or personal media.
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

const dir = 'dist/showcase'
const size = { width: 1080, height: 880 }
const browser = await chromium.launch({ executablePath:process.env.CHROMIUM_PATH })
const temporary = mkdtempSync(join(tmpdir(), 'studio-demo-'))
mkdirSync(dir, { recursive:true })
try {
  for (const lang of ['zh', 'en']) {
    const recording = lang === 'zh'
    const page = await browser.newPage({
      viewport:size, recordVideo: recording ? {dir:temporary, size} : undefined,
    })
    page.setDefaultTimeout(5000)
    const url = pathToFileURL('dist/avatar-studio.html')
    url.searchParams.set('lang',lang)
    await page.goto(url.href)
    const pause = ms => delay(recording ? ms : 80)
    const click = async (selector, duration = 480, button = 'left') => {
      await page.locator(selector).click({button})
      await pause(duration)
    }
    const shot = async name => {
      await page.mouse.move(20,20)
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({path:join(dir, lang+'-'+name+'.png')})
    }
    await page.locator('#discover').waitFor()
    await pause(700)
    await page.selectOption('#collection','forest')
    await pause(450)
    await click('#gallery button:first-child',950)
    await click('[data-role=assistant]')
    await page.selectOption('#collection','radio')
    await pause(400)
    await click('#gallery button:nth-child(5)',650)
    const slider = await page.locator('#diameter').boundingBox()
    await page.mouse.click(slider.x + slider.width - 2, slider.y + slider.height / 2)
    await pause(750)
    await shot('personal')
    await click('#discover',850)
    await click('[data-set=bloom]',900)
    await shot('team')
    await click('#missions>div:first-child .av-portrait button', 450, 'right')
    await click('[data-action=wave]', 1120)
    await click('#reports', 1200)
    await click('#missions>div:first-child summary', 800)
    await shot('reports')
    await click('#missions>div:nth-child(2) .av-member', 450, 'right')
    await click('[data-action=relay]', 1050)
    await click('#missions>div:first-child .av-member', 450, 'right')
    await click('[data-action=pat]', 950)
    await click('[data-set=radio]', 1250)
    await click('#pages',700)
    await click('[data-kind=echo]',1050)
    await click('[data-kind=duet]',1450)
    await click('[data-kind=visit]',1800)
    await click('input[value=pat]')
    await page.locator('#from-ai button').hover()
    await page.mouse.down()
    await pause(970)
    await page.mouse.up()
    await pause(780)
    await click('#theme')
    await click('[data-name=search]',950)
    await click('[data-name=execute]',950)
    await click('[data-name=writing]',850)
    await click('[data-name=completed]',650)
    await click('#save')
    await shot('play')
    await pause(850)
    const video = page.video()
    await page.close()
    if (video) {
      execFileSync('ffmpeg', ['-v','error','-y','-i',await video.path(),'-an','-c:v','libx264',
        '-pix_fmt','yuv420p','-crf','18','-movflags','+faststart',join(dir,'tour.mp4')])
    }
  }
} finally {
  await browser.close()
  rmSync(temporary,{recursive:true,force:true})
}
