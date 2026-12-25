// What's new 按钮、小卡片、更新页：桌面和手机各看一遍，只读
import {mkdir, writeFile} from 'node:fs/promises'
import {chromium, devices} from 'playwright'
import {BASE, signIn} from './lib.mjs'
const OUT = 'out/explore-news'
await mkdir(OUT, {recursive: true})
const browser = await chromium.launch()
const results = []
const check = (name, ok, extra = '') => { results.push({name, ok: Boolean(ok), extra}); console.log(ok ? 'PASS' : 'FAIL', name, extra) }
const sizes = {
  '1280': {viewport: {width: 1280, height: 800}}, '1440': {viewport: {width: 1440, height: 900}},
  '1024': {viewport: {width: 1024, height: 768}}, phone: {...devices['iPhone 14'], defaultBrowserType: undefined},
}
const LABEL = {en: "What's new", zh: '最新动态', es: 'Novedades'}
async function run(size, locale, login = false) {
  const tag = `${size}-${locale}${login ? '-app' : ''}`
  const {defaultBrowserType, ...options} = sizes[size]
  const ctx = await browser.newContext({...options, locale: 'en-US'})
  try {
    await ctx.route(/\/api\/(bug-events|track\/events)|pvuv\.ai|clarity\.ms/, (r) => r.fulfill({status: 204, body: ''}))
    const page = await ctx.newPage()
    page.setDefaultTimeout(20000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 160)))
    if (login) await signIn(page)
    const prefix = locale === 'en' ? '' : `/${locale}`
    await page.goto(`${BASE}${prefix}${login ? '/creations' : '/'}`, {waitUntil: 'load'})
    const button = page.locator(`header button[aria-label^="${LABEL[locale]}"]:visible`)
    await button.waitFor()
    await page.waitForTimeout(2000)
    check(`${tag} 只有一个按钮`, (await button.count()) === 1)
    const dot = button.locator('span.bg-rose-500')
    check(`${tag} 有红点`, (await dot.count()) === 1)
    const label = await button.getByText(LABEL[locale], {exact: true}).boundingBox()
    check(`${tag} 文字显示`, size === 'phone' || size === '1024' || (login && size === '1280') ? !label || label.width <= 1 : label?.width > 20, JSON.stringify(label))
    check(`${tag} 页面没有横向溢出`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), String(await page.evaluate(() => document.documentElement.scrollWidth)))
    await page.screenshot({path: `${OUT}/${tag}-header.png`, clip: {x: 0, y: 0, width: page.viewportSize().width, height: 200}})
    await button.click()
    const card = page.locator('[data-open] ul:has(time)').first()
    await card.waitFor()
    await page.waitForTimeout(400)
    await page.screenshot({path: `${OUT}/${tag}-card.png`})
    const box = await card.boundingBox()
    check(`${tag} 卡片在屏幕内`, box.x >= 0 && box.x + box.width <= page.viewportSize().width, JSON.stringify(box))
    check(`${tag} 三条更新`, (await card.locator('li').count()) === 3)
    check(`${tag} 打开后红点消失`, (await dot.count()) === 0)
    const href = await card.locator('a').nth(2).getAttribute('href')
    await card.locator('a').nth(2).click()
    await page.waitForURL(/\/updates#/)
    await page.waitForTimeout(1500)
    const target = await page.locator(`[id="${href.split('#')[1]}"]`).boundingBox()
    check(`${tag} 跳到对应那条`, target && target.y >= 0 && target.y < page.viewportSize().height * 0.6, `${href} y=${target?.y}`)
    await page.screenshot({path: `${OUT}/${tag}-updates.png`})
    check(`${tag} 没有脚本报错`, errors.length === 0, errors.join(' | '))
  } catch (e) { check(`${tag} 执行出错`, false, e.message.slice(0, 300)) }
  await ctx.close()
}
await Promise.all([run('1440', 'en'), run('1280', 'en'), run('1024', 'es'), run('phone', 'en')])
await Promise.all([run('phone', 'zh'), run('1440', 'en', true), run('1280', 'en', true), run('phone', 'en', true)])
await browser.close()
await writeFile(`${OUT}/results.json`, JSON.stringify(results, null, 1))
process.exit(results.every((r) => r.ok) ? 0 : 1)
