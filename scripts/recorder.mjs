// 录制工具：登录 claude02，每一步截一张 1920×1080 的图，并记下要点的元素在图上的位置。
// 产物：public/<视频>/shots/*.png + public/<视频>/steps.json
import {mkdir, writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {BASE, signIn} from './lib.mjs'

// 录屏时藏掉和教学无关的浮层：反馈入口、评分条、示例视频（别人的歌，不出现在我们的视频里）
const HIDE_CSS = `
  [aria-label^="Feedback"], [aria-label="Dismiss feedback bar"], figure[aria-label="Lyric video style reference"],
  [aria-label="New product update available"] { visibility: hidden !important; }
  * { caret-color: transparent !important; }
`

export const PREVIEW_BOX = [16, 136, 1131, 636] // 编辑器左边预览区（16:9）

export async function recorder(video) {
  const dir = `public/${video}`
  await mkdir(`${dir}/shots`, {recursive: true})
  const browser = await chromium.launch()
  const ctx = await browser.newContext({viewport: {width: 1920, height: 1080}, locale: 'en-US', deviceScaleFactor: 1})
  await ctx.addInitScript((css) => {
    const add = () => {
      const s = document.createElement('style')
      s.textContent = css
      document.documentElement.appendChild(s)
    }
    if (document.documentElement) add()
    else document.addEventListener('DOMContentLoaded', add)
  }, HIDE_CSS)
  const page = await ctx.newPage()
  await signIn(page)
  const steps = {}
  const t0 = Date.now()
  const log = (...a) => console.log(`[${Math.round((Date.now() - t0) / 1000)}s]`, ...a)

  // 截图前藏掉：示例视频（别人的歌）及其说明、评分条。用 display:none，位置在藏完之后再量
  async function clean() {
    await page.evaluate(() => {
      const hide = (el) => el && (el.style.display = 'none')
      for (const f of document.querySelectorAll('figure')) if (/style reference/i.test(f.textContent || '')) hide(f)
      for (const p of document.querySelectorAll('p')) if (/^Example video only/.test((p.textContent || '').trim())) hide(p)
      // 创作页的打字机标题会轮播多种语言，截图时换成静态英文全句
      const h1 = document.querySelector('h1')
      if (h1 && /create your music/i.test(document.body.innerText) && !document.querySelector('[data-static-title]')) {
        const fixed = h1.cloneNode(false)
        fixed.setAttribute('data-static-title', '1')
        fixed.textContent = 'Ready to create your music video?'
        h1.style.display = 'none'
        h1.after(fixed)
      }
      for (const el of document.querySelectorAll('div, section, aside')) {
        const t = el.textContent || ''
        if (t.includes('How was your experience') && t.length < 220) hide(el)
      }
    })
  }

  async function box(locator) {
    const b = await locator.boundingBox().catch(() => null)
    return b ? [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)] : null
  }

  return {
    page,
    log,
    async goto(path) {
      await page.goto(`${BASE}${path}`, {waitUntil: 'networkidle'})
    },
    // targets: {名字: locator}；名字在 script.json 里用来指定光标去哪
    async shot(name, targets = {}, {settle = 900} = {}) {
      await page.waitForTimeout(settle)
      await clean()
      await page.waitForTimeout(150)
      const file = `shots/${name}.png`
      const boxes = {}
      for (const [k, loc] of Object.entries(targets)) {
        boxes[k] = Array.isArray(loc) ? loc : await box(loc)
        if (!boxes[k]) log(`  ! target ${name}.${k} not found`)
      }
      await page.screenshot({path: `${dir}/${file}`})
      steps[name] = {file: `${video}/${file}`, targets: boxes}
      log('shot', name, JSON.stringify(boxes))
    },
    async done(extra = {}) {
      await writeFile(`${dir}/steps.json`, JSON.stringify({...extra, steps}, null, 2))
      await browser.close()
    },
  }
}
