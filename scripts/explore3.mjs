// 摸底第三轮：打开已有项目（PROJECT_ID），逐个点标签页截图，拖到有歌词的位置，等导出完成并下载成片。不花积分。
import {mkdir, writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {BASE, dumpUi, signIn} from './lib.mjs'

const OUT = 'out/explore3'
const ID = process.env.PROJECT_ID
await mkdir(OUT, {recursive: true})
const browser = await chromium.launch()
const ctx = await browser.newContext({viewport: {width: 1920, height: 1080}, locale: 'en-US', acceptDownloads: true})
const page = await ctx.newPage()
const t0 = Date.now()
const sec = () => Math.round((Date.now() - t0) / 1000)
let n = 0
async function snap(name) {
  n += 1
  const tag = `${String(n).padStart(2, '0')}-${name}`
  await page.waitForTimeout(1200)
  await page.screenshot({path: `${OUT}/${tag}.png`})
  await dumpUi(page, `${OUT}/${tag}.txt`)
  console.log(`[${sec()}s] snap ${tag}`)
}

await signIn(page)
await page.goto(`${BASE}/creations/${ID}/preview`, {waitUntil: 'networkidle'})
await page.getByRole('tab', {name: 'Lyrics'}).or(page.getByRole('button', {name: 'Lyrics'})).first().waitFor({timeout: 60000})

// 拖到 15 秒：点时间轴刻度
await page.mouse.click(480, 908)
await snap('seek-15s')
for (const tab of ['Font', 'Scenes', 'Picture', 'Exports']) {
  await page.getByRole('tab', {name: tab}).or(page.getByRole('button', {name: tab, exact: true})).first().click()
  await snap(`tab-${tab.toLowerCase()}`)
}
// 竖屏
await page.getByRole('button', {name: '9:16'}).first().click().catch((e) => console.log('9:16', e.message))
await snap('ratio-9x16')
await page.getByRole('button', {name: '16:9'}).first().click().catch(() => {})

// 等导出完成，找下载
await page.getByRole('tab', {name: 'Exports'}).or(page.getByRole('button', {name: 'Exports', exact: true})).first().click()
for (let i = 0; i < 40; i++) {
  const dl = page.getByRole('button', {name: /download/i}).or(page.getByRole('link', {name: /download/i})).first()
  if (await dl.isVisible().catch(() => false)) {
    await snap('export-done')
    const [download] = await Promise.all([page.waitForEvent('download', {timeout: 120000}), dl.click()])
    await download.saveAs(`${OUT}/result.mp4`)
    console.log(`[${sec()}s] downloaded`, download.suggestedFilename())
    break
  }
  if (i % 3 === 0) await snap('export-wait')
  await page.waitForTimeout(15000)
}
await browser.close()
