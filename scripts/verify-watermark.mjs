// 上线后验证去水印弹窗、首页、LRC 工具、博客上传框。不扣积分、不付款：生成 / 导出 / 结账请求全部拦下，只记录内容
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
const SIZES = {desktop: {width: 1366, height: 768}, mobile: {width: 390, height: 844}}
const blocked = {status: 500, contentType: 'application/json', body: '{"code":-1,"message":"blocked by verify"}'}

async function open(size, login) {
  const viewport = SIZES[size]
  const mobile = size === 'mobile'
  const ctx = await browser.newContext({viewport, locale: 'en-US', isMobile: mobile, hasTouch: mobile})
  const page = await ctx.newPage()
  page.setDefaultTimeout(30000)
  page.errors = []
  page.checkouts = []
  page.on('pageerror', (e) => page.errors.push(e.message.slice(0, 200)))
  await ctx.route(/\/api\/lyric-videos(\/|\?|$)/, (route) => route.request().method() === 'GET' ? route.fallback() : route.fulfill(blocked))
  await ctx.route(/\/api\/payment\/checkout/, (route) => {
    page.checkouts.push(route.request().postDataJSON())
    return route.fulfill(blocked)
  })
  // 不触发飞书告警，也不污染统计
  await ctx.route(/\/api\/(bug-events|track\/events)|pvuv\.ai/, (route) => route.fulfill({status: 204, body: ''}))
  if (login) await signIn(page)
  return page
}
const inView = (box, size) => box && box.x >= 0 && box.y >= 0 && box.x + box.width <= SIZES[size].width + 1 && box.y + box.height <= SIZES[size].height

const jobs = {}
for (const size of ['desktop', 'mobile']) {
  jobs[`${size} 去水印弹窗`] = async () => {
    const page = await open(size, true)
    await page.goto(`${BASE}/creations/${ID}/preview`, {waitUntil: 'load'})
    const trigger = page.locator('[data-preview-stage]').getByRole('button', {name: 'Remove watermark', exact: true})
    await trigger.waitFor()
    const no = page.getByRole('button', {name: 'No thanks'})
    if (await no.isVisible().catch(() => false)) await no.click()
    check(`${size} 顶栏没有去水印按钮`, (await page.locator('header.top-nav-bar').getByText('Remove watermark').count()) === 0)
    await page.screenshot({path: `${OUT}/editor-${size}.png`})
    await trigger.click()
    const dialog = page.getByRole('dialog').filter({hasText: '5-song pack'})
    await dialog.waitFor()
    await page.waitForTimeout(800)
    await page.screenshot({path: `${OUT}/modal-${size}.png`})
    check(`${size} 留在编辑器，没有跳到定价页`, page.url().includes(`/creations/${ID}/preview`), page.url())
    check(`${size} 打开时没有选中关闭按钮`, await page.evaluate(() => document.activeElement?.getAttribute('role') === 'dialog'))
    const radios = dialog.getByRole('radio')
    check(`${size} 有三个选项`, (await radios.count()) === 3)
    check(`${size} 默认选中 Creator`, (await radios.nth(0).getAttribute('aria-checked')) === 'true')
    const cta = dialog.getByRole('button', {name: /^(Get|Remove).*\$/})
    check(`${size} 付款按钮不用滚动就能看到`, inView(await cta.boundingBox(), size), JSON.stringify(await cta.boundingBox()))
    for (const [index, product] of [[0, 'creator-monthly'], [1, '100-credits-pack'], [2, 'watermark-day-pass']]) {
      await radios.nth(index).click()
      if (index === 2) {
        await page.screenshot({path: `${OUT}/modal-${size}-song.png`})
        check(`${size} 选 $2.99 时出现升级提示`, await dialog.getByText('For $7 more').isVisible())
      }
      const sent = page.waitForRequest(/\/api\/payment\/checkout/)
      await cta.click()
      await sent
      await cta.waitFor()
      const body = page.checkouts.at(-1)
      check(`${size} 第 ${index + 1} 项结账商品正确`, body?.product_id === product, JSON.stringify(body))
      await page.waitForTimeout(500)
    }
    await dialog.getByRole('button', {name: 'Switch to the 5-song pack'}).click()
    check(`${size} 点升级提示会切到积分包`, (await radios.nth(1).getAttribute('aria-checked')) === 'true')
    check(`${size} 弹窗没有脚本报错`, page.errors.length === 0, page.errors.join(' | '))
  }
  jobs[`${size} 首页`] = async () => {
    const page = await open(size, false)
    await page.goto(`${BASE}/`, {waitUntil: 'load'})
    await page.waitForTimeout(2500)
    const upload = page.getByRole('button', {name: 'Upload song'}).first()
    check(`${size} 首页上传按钮首屏可见`, inView(await upload.boundingBox(), size), JSON.stringify(await upload.boundingBox()))
    const tab = page.locator('[data-mtb-desktop-tab], [data-mtb-touch-launcher]')
    check(`${size} 反馈标签还在`, await tab.waitFor().then(() => true, () => false))
    check(`${size} 反馈气泡和箭头已去掉`, (await page.locator('[data-mtb-desktop-guide]').count()) === 0)
    await page.screenshot({path: `${OUT}/home-${size}.png`})
    await page.locator('input[type=file]').first().setInputFiles(SONG)
    check(`${size} 首页选歌后弹出登录`, await page.getByRole('button', {name: /Google/}).first().waitFor().then(() => true, () => false))
    check(`${size} 首页没有脚本报错`, page.errors.length === 0, page.errors.join(' | '))
  }
  jobs[`${size} Suno 文章`] = async () => {
    const page = await open(size, false)
    await page.goto(`${BASE}/blog/suno-video-audio-download-guide`, {waitUntil: 'load'})
    await page.waitForTimeout(2500)
    await page.locator('.blog-uploader').scrollIntoViewIfNeeded()
    await page.screenshot({path: `${OUT}/blog-${size}.png`})
    check(`${size} 文章里有上传按钮`, await page.locator('.blog-uploader').getByRole('button', {name: 'Upload song'}).isEnabled())
    check(`${size} 文章没有脚本报错`, page.errors.length === 0, page.errors.join(' | '))
  }
}
jobs['LRC 工具（已登录）'] = async () => {
  const page = await open('desktop', true)
  await page.goto(`${BASE}/lrc-generator`, {waitUntil: 'load'})
  await page.waitForTimeout(2500)
  await page.locator('#free-lrc-tool input[accept="audio/*"]').setInputFiles(SONG)
  const button = page.getByRole('button', {name: 'Make the video'})
  await button.waitFor()
  await button.scrollIntoViewIfNeeded()
  await page.screenshot({path: `${OUT}/lrc.png`})
  await button.click()
  await page.waitForURL(/\/create\?source=home-upload/, {timeout: 60000})
  check('LRC 的歌自动带进制作页', await page.getByText('Your video starts automatically').waitFor().then(() => true, () => false), page.url())
  await page.screenshot({path: `${OUT}/lrc-create.png`})
}
jobs['LRC 工具（未登录）'] = async () => {
  const page = await open('mobile', false)
  await page.goto(`${BASE}/lrc-generator`, {waitUntil: 'load'})
  await page.waitForTimeout(2500)
  await page.locator('#free-lrc-tool input[accept="audio/*"]').setInputFiles(SONG)
  await page.getByRole('button', {name: 'Make the video'}).click()
  await page.waitForURL(/\/sign-in/, {timeout: 30000})
  check('未登录时先去登录，并记住要回到制作页', decodeURIComponent(page.url()).includes('resume=home-upload'), page.url())
}
await Promise.all(Object.entries(jobs).map(([name, run]) => run().catch((e) => check(`${name} 执行出错`, false, e.message.slice(0, 400)))))
await browser.close()
await writeFile(`${OUT}/results.json`, JSON.stringify(results, null, 1))
process.exit(results.every((r) => r.ok) ? 0 : 1)
