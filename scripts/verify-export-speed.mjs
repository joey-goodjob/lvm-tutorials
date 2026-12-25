// 用测试账号的旧项目导出一次，记录排队和渲染各花多久。导出不扣积分。
import {mkdir, writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {BASE, signIn} from './lib.mjs'
await mkdir('out/explore-export', {recursive: true})
const ID = process.env.PROJECT_ID
const browser = await chromium.launch()
const page = await (await browser.newContext({viewport: {width: 1440, height: 900}, locale: 'en-US'})).newPage()
page.setDefaultTimeout(60000)
await page.route(/pvuv\.ai|clarity\.ms/, (r) => r.fulfill({status: 204, body: ''}))
await signIn(page)
const read = async () => (await (await page.request.get(`${BASE}/api/lyric-videos/${ID}`)).json()).data
const before = await read()
const list = (d) => d.exports || d.project?.exports || []
const settings = list(before)[0]?.settings
const started = Date.now()
const res = await page.request.post(`${BASE}/api/lyric-videos/${ID}/exports`, {
  headers: {Origin: BASE}, data: {settings: typeof settings === 'string' ? JSON.parse(settings) : settings || {}},
})
const body = await res.json()
console.log('EXPORT start', res.status(), body.code, body.message || '', 'exports before', list(before).length, 'keys', Object.keys(before).join(','))
if (body.code !== 0) { await browser.close(); process.exit(1) }
const id = body.data?.export?.id || body.data?.id || body.data?.exportId
for (;;) {
  await new Promise((done) => setTimeout(done, 3000))
  const now = list(await read()).find((x) => x.id === id) || {}
  if (['ready', 'success', 'failed'].includes(now.status) || Date.now() - started > 1200000) {
    console.log('EXPORT', id, now.status, Math.round((Date.now() - started) / 1000) + 's'); break
  }
}
await browser.close()
await writeFile('out/explore-export/done.txt', id || '')
