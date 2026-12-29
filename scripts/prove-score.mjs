// Run only after building the studio and installing ACE-Step 1.5 Turbo locally.
// Uses the real production runner and one fresh browser, no fixture responses.
import assert from 'node:assert/strict'
import { stat } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import { launch } from '../runtime/launch.mjs'

assert.ok(process.env.ACESTEP_PROJECT_ROOT, 'Set ACESTEP_PROJECT_ROOT to the installed ACE-Step 1.5 folder.')
process.env.STUDIO_NO_OPEN = '1'
const app = await launch({localPort:0})
let browser, page
const prompt = 'Original instrumental for a dawn walk, warm acoustic texture with soft piano and light brushed percussion'
const button = name => page.getByRole('button',{name,exact:true})
const cancel = () => button('Cancel generation')
try {
  browser = await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || 'chrome'})
  page = await browser.newPage({viewport:{width:1440,height:920},serviceWorkers:'block'})
  const errors = []
  const actions = []
  page.on('pageerror',error=>errors.push(error.message))
  page.on('dialog',async dialog=>{
    if (dialog.message()==='Create an original track on this computer? Confirm you have the rights to the description and any lyrics.')
      await dialog.accept()
    else {
      errors.push('Unexpected dialog')
      await dialog.dismiss()
    }
  })
  await page.context().route('**/*', route=>{
    const request = route.request()
    const url = new URL(request.url())
    if (url.protocol!=='http:' || url.hostname!=='127.0.0.1') {
      errors.push('Unexpected connection to '+url.hostname)
      return route.abort()
    }
    if (request.method()==='POST' && url.pathname==='/score')
      actions.push(request.postDataJSON().action)
    return route.continue()
  })
  await page.goto(app.url+'#/creative/music')
  await button('Pro').click()
  const description = page.getByRole('textbox',{name:'Prompt',exact:true})
  await description.fill(prompt)
  await button('Acoustic').click()
  const alert = page.locator('.cr-music [role=alert]')
  const ready = page.getByText(/Ready on this computer\. You can stop generation/)
  await ready.or(button('Check again')).first().waitFor()
  if (!await ready.isVisible()) throw Error(await page.locator('.cr-music p').allTextContents().then(p=>p.join(' ')))
  const submit = async () => {
    await button('Generate').click()
    await cancel().or(alert).first().waitFor()
    if (await alert.isVisible()) throw Error(await alert.innerText())
    await page.locator('.cr-music [role=status]').waitFor()
  }
  // Cancelling a private worker waits for it to exit before allowing another job.
  await submit()
  await cancel().click()
  await button('Generate').waitFor()
  assert.equal(actions.filter(a=>a==='cancel').length,1)
  await submit()
  await page.reload()
  await button('Resume track').waitFor()
  assert.equal(await description.inputValue(),prompt)
  assert.equal(await button('Acoustic').getAttribute('aria-pressed'),'true')
  await button('Resume track').click()
  const link = page.locator('a[download="score.mp3"]')
  await link.or(alert).first().waitFor({timeout:41*60_000})
  if (await alert.isVisible()) throw Error(await alert.innerText())
  assert.equal(actions.filter(a=>a==='submit').length,2,'Recovery resubmitted a track')
  const info = await link.evaluate(async a=>{
    const bytes = await (await fetch(a.href)).arrayBuffer()
    const audio = await new OfflineAudioContext(1,1,24000).decodeAudioData(bytes)
    let peak = 0
    for (const value of audio.getChannelData(0)) peak = Math.max(peak,Math.abs(value))
    return {peak,seconds:audio.duration,size:bytes.byteLength}
  })
  assert.ok(info.peak>.01 && info.seconds>45 && info.seconds<75,'Expected a non-silent one-minute track')
  const [download] = await Promise.all([page.waitForEvent('download'),link.click()])
  assert.equal((await stat(await download.path())).size,info.size)
  await page.reload()
  await link.waitFor()
  await button('Use in Studio').click()
  await page.waitForURL('**/#/studio/**')
  await button('Music').click()
  await page.getByRole('button',{name:/^Score · Original instrumental/}).waitFor()
  assert.equal(await page.getByRole('button',{name:/^Score · Original instrumental/}).getAttribute('aria-pressed'),'true')
  assert.deepEqual(errors,[])
  console.log('Verified local cancellation, recovery, MP3 download and Studio reuse.',info)
} finally {
  try {
    if (page && await cancel().isEnabled({timeout:1000}).catch(()=>false)) {
      await cancel().click()
      await cancel().waitFor({state:'detached',timeout:15000})
    }
  } finally {
    await browser?.close()
    app.stop()
  }
}
