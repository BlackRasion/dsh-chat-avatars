import { directory } from '../src/team.js'
import assert from 'node:assert/strict'

// Only the model is scripted. DSH runs its own tools, scheduler and projections.
// Gates let Chromium observe each state before the model can finish the turn.
export function dispatch(stream) {
  const first = Promise.withResolvers()
  const rest = Promise.withResolvers()
  const reported = new Set()
  const closeFirst = Promise.withResolvers()
  const retry = Promise.withResolvers()
  const resend = Promise.withResolvers()
  const finish = Promise.withResolvers()
  const end = Promise.withResolvers()
  let step = 0, attempts = 0
  const names = Array.from({length:12}, (_,i) => 'research-' + i)

  async function reply(req, res) {
    let body = ''
    for await (const chunk of req) body += chunk
    if (!req.url.endsWith('/messages')) return res.end('{"data":[]}')
    const { tools, messages } = JSON.parse(body)
    const member = JSON.stringify(messages[0]).match(/AV-CHILD-(\d+)/)?.[1]
    const calls = []
    if (member != null) {
      if (messages.length === 1) {
        await (Number(member) < 4 ? first : rest).promise
        calls.push(['send_message', {agent:'lead', message:'AV-REPORT-' + member}])
      } else if (messages.length <= 3) {
        if (Number(member) < 4) {
          reported.add(member)
          await closeFirst.promise
        }
      } else {
        if (++attempts === 1) return // Stop in the child pane before any model reply.
        await finish.promise
      }
    } else if (tools?.some(t => t.name === 'subagent')) {
      if (++step === 1) {
        names.forEach((name,i) => calls.push(['subagent', {name,description:'Test member ' + i,prompt:'AV-CHILD-' + i}]))
      } else if (step === 2 || step === 3) {
        await (step === 2 ? resend : retry).promise
        calls.push(['send_message', {agent:names[11],message:'One more check'}])
      } else await end.promise
    }
    return stream(res, calls.length ? calls.map(([name,value]) => ({type:'tool_use',name,value}))
      : [{type:'text',value:'Team check complete'}])
  }

  async function check({page,input,errors}) {
    const capture = process.env.AVATAR_CAPTURE
    if (capture) await page.getByText(/Unable to create default workspace/).waitFor({state:'hidden'})
    await input.fill('Avatar team check')
    await input.press('Enter')
    const count = async (selector,n) => page.waitForFunction(([s,k]) => document.querySelectorAll(s).length === k,[selector,n])
    await count('.av-team [data-phase=working]',12)
    // Change the set mid-turn. Compare actual rendered portraits in the host.
    await page.locator('.av-launch').click()
    await page.locator('#teams').click()
    assert.ok(await page.isChecked('#team-lead'))
    await page.locator('[data-set=forest]').click()
    await page.locator('[data-set=whale]').click()
    await page.locator('[data-set=whale] i').evaluateAll(icons => {
      window.whales = icons.map(icon => icon.style.backgroundImage)
    })
    await page.locator('#save').click()
    await page.getByText('Saved to this workspace',{exact:true}).waitFor()
    await page.locator('#close').click()
    await page.waitForFunction(() => {
      const lead = document.querySelector('.av-live [data-who=assistant] .av-image')
      return lead && getComputedStyle(lead).backgroundImage === window.whales[3]
    })
    const slots = locator => locator.evaluateAll(images => images.map(image =>
      window.whales.indexOf(getComputedStyle(image).backgroundImage)))
    const seats = page.locator('.av-team .av-face')
    const assigned = await slots(seats.locator('.av-image'))
    assert.ok(assigned.every(slot => slot >= 0 && slot !== 3))
    const labels = await seats.evaluateAll(els => els.map(el => el.title.split(' · ').slice(0,2).join(' · ')))
    assert.deepEqual(labels.map(label => label.split(' · ')[0]).sort(), [...names].sort())
    assert.equal(await page.locator('.av-team .av-face:visible').count(),4)
    const more = page.locator('.av-more')
    assert.equal(await more.textContent(),'+8')
    await more.click()
    await count('.av-roster .av-face',12)
    if (capture) await page.screenshot({path:'dist/dispatch.png'})
    await page.keyboard.press('Escape')
    await page.locator('.av-roster').waitFor({state:'hidden'})
    await page.evaluate(() => {
      window.receipts = []
      new MutationObserver(records => {
        for (const {target,addedNodes} of records) {
          for (const node of addedNodes) {
            if (node.classList?.contains('av-cue')) window.receipts.push(target.classList.contains('av-more')
              ? '+' : target.title.split(' · ')[0] || 'lead')
          }
        }
      }).observe(document.querySelector('.av-live'),{subtree:true,childList:true})
    })
    first.resolve()
    // Let the reports arrive well before completion. They must not start a flight.
    // DSH may defer rendering the reports until the parent resumes.
    for (let i = 0; i < 100 && reported.size < 4; i++) await page.waitForTimeout(50)
    assert.equal(reported.size,4)
    await page.waitForTimeout(650)
    assert.deepEqual(await page.evaluate(() => window.receipts),[])
    closeFirst.resolve()
    await count('.av-team [data-phase=completed]',4)
    // A DOM marker alone does not prove that the composer didn't clip the flight.
    const plane = page.locator('.av-live .av-flight')
    await plane.waitFor()
    // Keep the receipt open while DSH schedules the next eight completions.
    // Only hold the lead's sparkle. The plane and host clock run normally.
    const sparkle = await plane.evaluateHandle(el => {
      const mark = el.closest('.av-live').querySelector(':scope > .av-badge .av-cue')
      const animation = mark.getAnimations()[0]
      animation.pause()
      return animation
    })
    const flight = await plane.evaluate(async el => {
      const animation = el.getAnimations()[0]
      await animation.ready
      const origin = el.parentElement.getBoundingClientRect()
      const target = el.closest('.av-live').querySelector('[data-who=assistant]').getBoundingClientRect()
      const midway = await new Promise(resolve => {
        const observer = new IntersectionObserver(([entry]) => {
          if (entry.intersectionRatio > .9) {
            observer.disconnect()
            resolve(true)
          }
        }, {threshold:.9})
        observer.observe(el)
        const end = () => { observer.disconnect(); resolve(false) }
        animation.finished.then(end, end)
      })
      let moved = false
      while (animation.playState === 'running') {
        const r = el.getBoundingClientRect()
        if (r.x + r.width/2 < origin.x && r.x > target.x && r.bottom < origin.top && +getComputedStyle(el).opacity > .7) {
          moved = true
          break
        }
        await new Promise(requestAnimationFrame)
      }
      return {midway, moved}
    })
    assert.deepEqual(flight,{midway:true,moved:true})
    if (capture) await page.screenshot({path:'dist/return.png'})
    rest.resolve()
    await count('.av-team [data-phase=completed]',12)
    await page.waitForFunction(() => window.receipts.includes('+'))
    await sparkle.evaluate(animation => animation.play())
    await sparkle.dispose()
    const receipts = await page.evaluate(() => window.receipts)
    assert.deepEqual(receipts.sort(), [...names.slice(0,4), 'lead', '+'].sort())
    assert.match(await more.getAttribute('title'), /Done 12$/)
    resend.resolve()
    await count('.av-team [data-phase=working]',1)
    await count('.av-member',12)
    const rows = page.locator('[data-av-role=agent]')
    await rows.evaluateAll(els => els.forEach(el => el.querySelector('[data-disclosure-row]')?.click()))
    // Compare the actual host disclosures with both the strip and the row.
    await page.waitForFunction(() => document.querySelectorAll('[data-av-role=agent]').length === 12 &&
      [...document.querySelectorAll('[data-av-role=agent]')].every(el => el.textContent.includes('AV-REPORT-')))
    const reports = await rows.evaluateAll(els => els.map(row => ({
      id: row.textContent.match(/From session ([a-f0-9-]+)/)?.[1],
      index: Number(row.textContent.match(/AV-REPORT-(\d+)/)?.[1]),
      title: row.querySelector('.av-member')?.title,
    })))
    assert.equal(new Set(reports.map(r => r.id)).size, 12)
    const members = reports.map(({id,index}) => ({id,name:names[index]}))
    const expected = directory({members}, {team:'whale'})
    const byName = new Map(labels.map((label,i) => [label, assigned[i]]))
    assert.deepEqual(await slots(rows.locator('.av-member .av-image')), reports.map(row => byName.get(row.title)))
    for (const {id,title} of reports) {
      assert.ok(id)
      assert.equal(title, expected.label(id))
    }
    assert.deepEqual(reports.map(r => r.title).sort(), labels.sort())
    await page.locator('button').filter({hasText:/^Subagents/}).first().click()
    await page.locator('[aria-label="Open Test member 11 in sidebar"]').click()
    await page.locator('[aria-label="Stop generating"]').nth(1).click()
    const worker = page.locator('.av-team .av-badge:has([title^="research-11 "])')
    const phase = name => worker.and(page.locator('[data-phase=' + name + ']')).waitFor({state:'attached'})
    await phase('settling')
    assert.equal(await worker.locator('.av-cue').count(),0)
    retry.resolve()
    await count('.av-team [data-phase=working]',1)
    const returning = reports.find(r => r.index === 11)
    assert.equal(await worker.locator('.av-face').getAttribute('title'), returning.title + ' · Working')
    finish.resolve()
    await phase('completed')
    end.resolve()
    await page.locator('[data-conversation-session]').first().and(page.locator('[data-av-outcome=completed]')).waitFor()
    await count('.av-live',0)
    assert.deepEqual(errors,[])
    console.log('Verified 12 senders, batched handoffs, cancellation and reassignment')
  }
  return {reply,check}
}
