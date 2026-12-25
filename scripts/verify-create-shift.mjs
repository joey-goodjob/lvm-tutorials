// 手机上选歌 → 登录 → 回到 /create：歌还在不在、页面跳动多少、是谁推的。
// 不扣积分：生成 / 结账请求全部拦下；只会往测试账号里传一次歌。
import {mkdir, writeFile} from 'node:fs/promises'
import {chromium, webkit, devices} from 'playwright'
import {BASE, signIn} from './lib.mjs'

const OUT = 'out/explore-shift'
const SONG = process.env.SONG_FILE
await mkdir(OUT, {recursive: true})
const report = []
const blocked = {status: 500, contentType: 'application/json', body: '{"code":-1,"message":"blocked by verify"}'}
// 新注册用户看到的签到横幅；测试账号自己的进度不一定有代表性
const at = (h) => new Date(Date.now() + h * 3600e3).toISOString()
const rewards = {code: 0, message: 'ok', data: {available: true, status: {
  milestones: [[2, 10, 24], [4, 10, 72], [7, 20, 144]].map(([day, credits, h]) => ({day, credits, state: 'locked', unlocksAt: at(h), claimedAt: null})),
  nextClaimableDay: null, nextLockedDay: 2, nextUnlocksAt: at(24), claimedCount: 0, totalCount: 3,
  earnedCredits: 0, totalPossibleCredits: 40, creditValidDays: 14, allClaimed: false}}}

const observe = () => {
  window.__shifts = []
  const name = (n) => !n ? '?' : n.nodeType !== 1 ? `#text "${(n.textContent || '').slice(0, 30)}"` :
    `${n.tagName.toLowerCase()}.${String(n.className?.baseVal ?? n.className).slice(0, 60)} "${(n.innerText || '').replace(/\s+/g, ' ').slice(0, 50)}"`
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) window.__shifts.push({t: Math.round(e.startTime), v: +e.value.toFixed(4), input: e.hadRecentInput,
        sources: (e.sources || []).map((s) => ({el: name(s.node), from: [Math.round(s.previousRect.y), Math.round(s.previousRect.height)], to: [Math.round(s.currentRect.y), Math.round(s.currentRect.height)]}))})
    }).observe({type: 'layout-shift', buffered: true})
  } catch { /* WebKit 没有这个接口 */ }
}
// CLS 的官方算法：间隔不超过 1 秒、总长不超过 5 秒的一组跳动里最大的一组
const cls = (list) => {
  let best = 0, sum = 0, first = 0, last = 0
  for (const s of list.filter((x) => !x.input)) {
    if (sum && s.t - last < 1000 && s.t - first < 5000) sum += s.v
    else { sum = s.v; first = s.t }
    last = s.t; best = Math.max(best, sum)
  }
  return +best.toFixed(4)
}

async function run(label, type, device, {available = true, resume = true} = {}) {
  const browser = await type.launch()
  const ctx = await browser.newContext({...devices[device], locale: 'en-US'})
  const row = {label}
  report.push(row)
  try {
    await ctx.route(/\/api\/lyric-videos(\/|\?|$)/, (r) => r.request().method() === 'GET' ? r.fallback() : r.fulfill(blocked))
    await ctx.route(/\/api\/payment\/checkout/, (r) => r.fulfill(blocked))
    await ctx.route(/\/api\/(bug-events|track\/events)|pvuv\.ai|clarity\.ms/, (r) => r.fulfill({status: 204, body: ''}))
    await ctx.route(/\/api\/user\/return-offer/, (r) => r.fulfill({status: 200, contentType: 'application/json', body: '{"code":0,"data":{"offer":null}}'}))
    await ctx.route(/\/api\/user\/return-rewards/, async (r) => {
      if (r.request().method() !== 'GET') return r.fulfill(blocked)
      await new Promise((done) => setTimeout(done, 700))
      return r.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify(available ? rewards : {code: 0, data: {available: false, status: null}})})
    })
    const page = await ctx.newPage()
    page.setDefaultTimeout(45000)
    row.errors = []
    page.on('pageerror', (e) => row.errors.push(e.message.slice(0, 200)))
    await page.addInitScript(observe)
    if (resume) {
      await page.goto(`${BASE}/audio-to-lyric-video`, {waitUntil: 'load'})
      await page.waitForTimeout(3000)
      await page.locator('input[type=file]').first().setInputFiles(SONG)
      await page.getByRole('button', {name: /Google/}).first().waitFor()
      await page.waitForTimeout(4000)
      row.saved = await page.evaluate(() => new Promise((done) => {
        const marker = sessionStorage.getItem('lyric-video-pending-upload-reselect')
        const open = indexedDB.open('lyric-video-pending')
        open.onerror = () => done({marker, error: String(open.error)})
        open.onsuccess = () => {
          if (!open.result.objectStoreNames.contains('uploads')) return done({marker, record: false})
          const get = open.result.transaction('uploads').objectStore('uploads').get('home-audio')
          get.onsuccess = () => done({marker, record: Boolean(get.result), keys: Object.keys(get.result || {})})
          get.onerror = () => done({marker, error: String(get.error)})
        }
      }))
    }
    await signIn(page)
    await page.goto(`${BASE}/create${resume ? '?resume=home-upload&mode=lyric' : ''}`, {waitUntil: 'load'})
    if (resume) {
      const kept = page.getByText(/Your video starts automatically|Song uploaded|Uploaded/i).first().waitFor({timeout: 60000}).then(() => true, () => false)
      const lost = page.getByText(/select your (song|file)|choose .* again|re-?select/i).first().waitFor({timeout: 60000}).then(() => false, () => new Promise(() => {}))
      row.songKept = await Promise.race([kept, lost])
    }
    for (const [i, wait] of [1500, 3000, 3000].entries()) { await page.waitForTimeout(wait); await page.screenshot({path: `${OUT}/${label}-${i}.png`}) }
    await page.waitForTimeout(3000)
    row.url = page.url()
    const shifts = await page.evaluate(() => window.__shifts)
    row.cls = cls(shifts)
    row.shifts = shifts.filter((s) => s.v >= 0.005)
  } catch (e) { row.failed = e.message.slice(0, 500) }
  await browser.close()
}

await run('chrome-android-resume', chromium, 'Pixel 7')
await run('chrome-android-plain', chromium, 'Pixel 7', {resume: false})
await run('chrome-android-no-banner', chromium, 'Pixel 7', {resume: false, available: false})
await run('webkit-iphone-resume', webkit, 'iPhone 14')
await writeFile(`${OUT}/results.json`, JSON.stringify(report, null, 1))
for (const r of report) {
  console.log(`\n### ${r.label} cls=${r.cls} songKept=${r.songKept} saved=${JSON.stringify(r.saved)} errors=${JSON.stringify(r.errors)} ${r.failed || ''} ${r.url || ''}`)
  for (const s of r.shifts || []) console.log(`  ${s.t}ms ${s.v}${s.input ? ' (input)' : ''} ` + s.sources.map((x) => `${x.el} y${x.from}→${x.to}`).join(' | '))
}
