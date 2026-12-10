// 摸底：登录 claude02，截图创作页和上传歌曲后的样子，导出所有可操作元素。
// 不点生成，不扣积分。产物在 out/explore/
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import {BASE, dumpUi, signIn} from './lib.mjs'

const OUT = 'out/explore'
const SONG = process.env.SONG_FILE || 'out/song.mp3'
await mkdir(OUT, {recursive: true})

const browser = await chromium.launch()
const ctx = await browser.newContext({viewport: {width: 1920, height: 1080}, locale: 'en-US'})
const page = await ctx.newPage()
const logs = []
page.on('console', (m) => m.type() === 'error' && logs.push(m.text()))

let n = 0
async function snap(name) {
  n += 1
  const tag = `${String(n).padStart(2, '0')}-${name}`
  await page.waitForTimeout(1500)
  await page.screenshot({path: `${OUT}/${tag}.png`})
  await dumpUi(page, `${OUT}/${tag}.txt`)
  console.log('snap', tag, page.url())
}

await signIn(page)

await page.goto(`${BASE}/create`, {waitUntil: 'networkidle'})
await snap('create')
await page.screenshot({path: `${OUT}/${String(n).padStart(2, '0')}-create-full.png`, fullPage: true})

// 找音频上传框
const inputs = page.locator('input[type=file]')
const count = await inputs.count()
console.log('file inputs:', count)
let picked = -1
for (let i = 0; i < count; i++) {
  const accept = (await inputs.nth(i).getAttribute('accept')) || ''
  console.log(' input', i, 'accept=', accept)
  if (picked < 0 && /audio|mp3|\*/.test(accept)) picked = i
}
if (picked < 0 && count) picked = 0
if (picked >= 0) {
  await inputs.nth(picked).setInputFiles(SONG)
  await page.waitForTimeout(6000)
  await snap('after-upload')
  await page.waitForTimeout(8000)
  await snap('after-upload-14s')
}

await page.goto(`${BASE}/creations`, {waitUntil: 'networkidle'})
await snap('creations')

await page.goto(`${BASE}/`, {waitUntil: 'networkidle'})
await snap('home')

console.log('console errors:', logs.slice(0, 20))
await browser.close()
