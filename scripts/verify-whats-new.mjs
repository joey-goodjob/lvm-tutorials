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
  '1024': {viewport: {width: 1024, height: 768}}, '768': {viewport: {width: 768, height: 1024}}, small: {viewport: {width: 360, height: 740}, isMobile: true, hasTouch: true, deviceScaleFactor: 2}, phone: {...devices['iPhone 14'], defaultBrowserType: undefined},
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
    check(`${tag} 文字显示`, ['phone', 'small', '768', '1024'].includes(size) || (login && size === '1280') ? !label || label.width <= 1 : label?.width > 20, JSON.stringify(label))
    check(`${tag} 页面没有横向溢出`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), String(await page.evaluate(() => document.documentElement.scrollWidth)))
    // 顶栏里看得见的文字和按钮：不能互相压住、不能出屏幕、按钮文字不能折行
    const layout = await page.evaluate(() => {
      const header = [...document.querySelectorAll('header')].find((h) => h.querySelector('button[aria-label]') && h.getBoundingClientRect().width > 0)
      const items = [...header.querySelectorAll('a, button, span, img')].filter((el) => {
        if (el.closest('[role=menu], .sr-only') || el.matches('a, button') && el.querySelector('a, button')) return false
        const box = el.getBoundingClientRect()
        const leaf = el.matches('button, img') || [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
        return leaf && box.width > 4 && box.height > 4 && el.checkVisibility({visibilityProperty: true, opacityProperty: true})
      }).map((el) => {
        const range = document.createRange(); range.selectNodeContents(el)
        const lines = new Set([...range.getClientRects()].filter((r) => r.width > 4 && r.height > 8).map((r) => Math.round(r.bottom / 12)))
        return {el, name: (el.innerText || el.getAttribute('aria-label') || el.tagName).trim().slice(0, 24), box: el.getBoundingClientRect(), text: el.children.length === 0 && el.tagName !== 'IMG' && lines.size > 1}
      })
      const bar = items.filter((x) => x.box.bottom < 190)
      const problems = []
      for (const [i, a] of bar.entries()) {
        if (a.box.right > innerWidth + 1 || a.box.left < 0) problems.push(`出屏幕：${a.name}`)
        if (a.text && a.box.top > 42) problems.push(`折行：${a.name}`)
        for (const b of bar.slice(i + 1)) {
          if (a.el.contains(b.el) || b.el.contains(a.el)) continue
          const w = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left), h = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top)
          if (w > 3 && h > 3) problems.push(`重叠：${a.name} / ${b.name}`)
        }
      }
      return problems
    })
    check(`${tag} 顶栏没有重叠、折行、出屏幕`, layout.length === 0, layout.join('；'))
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
await Promise.all([run('1440', 'en'), run('1280', 'es'), run('1024', 'es'), run('phone', 'en'), run('small', 'en')])
await Promise.all([run('768', 'en'), run('phone', 'zh'), run('1440', 'en', true), run('1280', 'es', true)])
await Promise.all([run('1024', 'en', true), run('768', 'es', true), run('phone', 'en', true), run('small', 'en', true)])
await browser.close()
await writeFile(`${OUT}/results.json`, JSON.stringify(results, null, 1))
process.exit(results.every((r) => r.ok) ? 0 : 1)
