// 摸底第二轮：上传 → 截前 60 秒 → 点生成 → 每 20 秒截图直到编辑器出来 → 打开导出窗口。
// 会花 claude02 约 20 积分。产物在 out/explore2/
import {copyFile, mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import {BASE, dumpUi, signIn} from './lib.mjs'

const OUT = 'out/explore2'
await mkdir(OUT, {recursive: true})
const SONG = 'out/Blue Ticket Stub.mp3'
await copyFile(process.env.SONG_FILE || 'out/song.mp3', SONG)

const browser = await chromium.launch()
const ctx = await browser.newContext({viewport: {width: 1920, height: 1080}, locale: 'en-US'})
const page = await ctx.newPage()
const t0 = Date.now()
const sec = () => Math.round((Date.now() - t0) / 1000)
let n = 0
async function snap(name, full = false) {
  n += 1
  const tag = `${String(n).padStart(2, '0')}-${name}`
  await page.screenshot({path: `${OUT}/${tag}.png`, fullPage: full})
  await dumpUi(page, `${OUT}/${tag}.txt`)
  console.log(`[${sec()}s] snap ${tag} ${page.url()}`)
}

await signIn(page)
await page.goto(`${BASE}/create`, {waitUntil: 'networkidle'})
await page.locator('input[type=file]').first().setInputFiles(SONG)
await page.getByRole('heading', {name: 'Song uploaded'}).waitFor({timeout: 120000})
console.log(`[${sec()}s] song uploaded`)
const end = page.locator('label:has-text("End") input')
console.log('end value before:', await end.inputValue().catch(() => '?'))
await end.click()
await end.press('ControlOrMeta+a')
await end.pressSequentially('60', {delay: 80})
await end.press('Tab')
await page.waitForTimeout(1000)
console.log('end value after:', await end.inputValue().catch(() => '?'))
const gen = page.getByRole('button', {name: /Generate Preview/})
await gen.waitFor({timeout: 60000})
for (let i = 0; i < 60 && !(await gen.isEnabled()); i++) await page.waitForTimeout(1000)
await snap('trimmed', true)

await gen.click()
let lastUrl = ''
for (let i = 0; i < 40; i++) {
  await page.waitForTimeout(i === 0 ? 4000 : 20000)
  const url = page.url()
  await snap(url !== lastUrl ? 'nav' : 'wait')
  lastUrl = url
  const exportBtn = page.getByRole('button', {name: /^Export/i}).first()
  if (await exportBtn.isVisible().catch(() => false) && (await exportBtn.isEnabled().catch(() => false))) {
    console.log(`[${sec()}s] export button visible`)
    await page.waitForTimeout(5000)
    await snap('editor-ready', true)
    await exportBtn.click()
    await page.waitForTimeout(2500)
    await snap('export-dialog')
    break
  }
}
await browser.close()
