// 上线后验证（不扣积分）：所有生成 / 导出请求都在浏览器里拦下来，只数次数
import {mkdir, writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {BASE, signIn} from './lib.mjs'

const OUT = 'out/explore-verify'
const SONG = process.env.SONG_FILE
const ID = process.env.PROJECT_ID
await mkdir(OUT, {recursive: true})
const browser = await chromium.launch()
const results = []
const check = (name, ok, extra = '') => { results.push({name, ok: Boolean(ok), extra}); console.log(ok ? 'PASS' : 'FAIL', name, extra) }
const DESKTOP = {width: 1366, height: 900}
const MOBILE = {width: 390, height: 844}
const banner = (page) => page.getByText('Your video starts automatically')

async function open(viewport, login = true) {
  const ctx = await browser.newContext({viewport, locale: 'en-US', isMobile: viewport.width < 600, hasTouch: viewport.width < 600})
  const page = await ctx.newPage()
  page.setDefaultTimeout(45000)
  page.errors = []
  page.writes = []
  page.on('pageerror', (e) => page.errors.push(e.message.slice(0, 200)))
  await ctx.route(/\/api\/lyric-videos(\/|\?|$)/, async (route) => {
    const req = route.request()
    if (req.method() === 'GET') return route.fallback()
    page.writes.push(`${req.method()} ${new URL(req.url()).pathname}`)
    return route.fulfill({status: 500, contentType: 'application/json', body: '{"code":-1,"message":"blocked by verify"}'})
  })
  await ctx.route(/\/api\/payment\//, (route) => route.abort())
  if (login) await signIn(page)
  return page
}
async function dismissDialogs(page) {
  const no = page.getByRole('button', {name: 'No thanks'})
  if (await no.isVisible().catch(() => false)) await no.click()
}
async function homeUpload(page) {
  await page.goto(`${BASE}/`, {waitUntil: 'load'})
  await page.waitForTimeout(3000)
  await page.locator('input[type=file]').first().setInputFiles(SONG)
  await page.waitForURL(/\/create\?source=home-upload/, {timeout: 60000})
}

const jobs = {
  async autoStart() {
    const page = await open(DESKTOP)
    await homeUpload(page)
    await dismissDialogs(page)
    await banner(page).waitFor()
    await page.screenshot({path: `${OUT}/auto-start-desktop.png`})
    check('倒计时说明要用 20 积分', await page.getByText(/Uses 20 credits/).isVisible())
    await page.waitForTimeout(12000)
    check('倒计时结束后只提交 1 次', page.writes.length === 1, page.writes.join(', '))
    await page.reload({waitUntil: 'load'})
    await page.waitForTimeout(9000)
    check('刷新后不会再次自动开始', page.writes.length === 1 && !(await banner(page).isVisible()), page.writes.join(', '))
    check('自动开始流程没有脚本报错', page.errors.length === 0, page.errors.join(' | '))
  },
  async cancelMobile() {
    const page = await open(MOBILE)
    await homeUpload(page)
    await dismissDialogs(page)
    await banner(page).waitFor()
    await page.waitForTimeout(1200)
    await page.screenshot({path: `${OUT}/auto-start-mobile.png`})
    const cancel = await page.getByRole('button', {name: 'Adjust first'}).boundingBox()
    check('手机端倒计时和取消按钮在屏幕内', cancel && cancel.y >= 0 && cancel.y + cancel.height <= MOBILE.height, JSON.stringify(cancel))
    await page.getByRole('button', {name: 'Adjust first'}).click()
    await page.waitForTimeout(8000)
    check('手机端点 Adjust first 后不会开始', page.writes.length === 0 && !(await banner(page).isVisible()), page.writes.join(', '))
    check('手动生成按钮仍可用', await page.getByRole('button', {name: /Generate preview/}).isEnabled())
  },
  async exportStrip() {
    await Promise.all([['desktop', DESKTOP], ['mobile', MOBILE]].map(async ([name, vp]) => {
      const page = await open(vp)
      // 测试作品都导出过，把导出记录改成空，模拟第一次做完视频
      await page.route(new RegExp(`/api/lyric-videos/${ID}(/share)?(\\?|$)`), async (route) => {
        if (route.request().method() !== 'GET') return route.fallback()
        const res = await route.fetch()
        const body = await res.json().catch(() => null)
        if (body?.data && Array.isArray(body.data.exports)) { body.data.exports = []; if ('completedExportCount' in body.data) body.data.completedExportCount = 0 }
        return route.fulfill({response: res, json: body})
      })
      await page.goto(`${BASE}/creations/${ID}/preview`, {waitUntil: 'load'})
      const btn = page.getByRole('button', {name: 'Export free'})
      await btn.waitFor().catch(() => {})
      await dismissDialogs(page)
      await page.waitForTimeout(2500)
      await page.screenshot({path: `${OUT}/strip-${name}.png`})
      const box = await btn.boundingBox().catch(() => null)
      check(`${name} 导出条在屏幕内可见`, box && box.y + box.height <= vp.height && box.x + box.width <= vp.width, JSON.stringify(box))
      if (box) {
        await btn.click()
        await page.waitForTimeout(2500)
        check(`${name} 点击后只提交 1 次导出`, page.writes.filter((w) => w.endsWith('/exports')).length === 1, page.writes.join(', '))
      }
    }))
  },
  async exportedProjectHasNoStrip() {
    const page = await open(DESKTOP)
    await page.goto(`${BASE}/creations/${ID}/preview`, {waitUntil: 'load'})
    await page.waitForTimeout(9000)
    check('导出过的作品不显示导出条', !(await page.getByRole('button', {name: 'Export free'}).isVisible()))
  },
  async pricing() {
    const page = await open(DESKTOP)
    const back = `/creations/${ID}/preview`
    await page.goto(`${BASE}/pricing?returnTo=${encodeURIComponent(back)}`, {waitUntil: 'load'})
    const card = page.locator('a', {hasText: 'One Clean Song'})
    await card.waitFor()
    await page.waitForTimeout(2500)
    check('定价页卡片显示 $2.99', /\$2\.99/.test(await card.innerText()))
    check('从作品进入时卡片回到该作品', (await card.getAttribute('href')) === back, await card.getAttribute('href'))
    await page.locator('#pay-once').scrollIntoViewIfNeeded()
    await page.locator('#pay-once').screenshot({path: `${OUT}/pricing-once.png`})
    const m = await open(MOBILE, false)
    await m.goto(`${BASE}/pricing`, {waitUntil: 'load'})
    await m.waitForTimeout(2000)
    check('未登录时卡片去制作页', (await m.locator('a', {hasText: 'One Clean Song'}).getAttribute('href')) === '/create')
    await m.locator('#pay-once').screenshot({path: `${OUT}/pricing-once-mobile.png`})
  },
  async home() {
    await Promise.all([['desktop', DESKTOP], ['mobile', MOBILE]].map(async ([name, vp]) => {
      const page = await open(vp, false)
      await page.goto(`${BASE}/`, {waitUntil: 'load'})
      await page.waitForTimeout(3000)
      check(`${name} 首页没有 Suno 链接框`, (await page.locator('[id$="-hero-suno-url"]').count()) === 0)
      check(`${name} 首页上传按钮可点`, await page.getByRole('button', {name: 'Upload song'}).first().isEnabled())
      await page.screenshot({path: `${OUT}/home-${name}.png`})
      check(`${name} 首页没有脚本报错`, page.errors.length === 0, page.errors.join(' | '))
    }))
  },
}
await Promise.all(Object.entries(jobs).map(([name, run]) => run().catch((e) => check(`${name} 执行出错`, false, e.message.slice(0, 400)))))
await browser.close()
await writeFile(`${OUT}/results.json`, JSON.stringify(results, null, 1))
process.exit(results.every((r) => r.ok) ? 0 : 1)
