// 各条视频共用的网站操作：建项目、等编辑器、拖到第一句歌词、导出下载
import {writeFile} from 'node:fs/promises'
import {BASE} from './lib.mjs'

export const tab = (page, name) => page.getByRole('button', {name, exact: true}).first()

export async function waitEditor(page, timeout = 900000) {
  await tab(page, 'Lyrics').waitFor({timeout})
  await page.waitForTimeout(3000)
}

export function projectIdFromUrl(url) {
  const m = url.match(/creations\/([^/?]+)\/preview/)
  return m ? m[1] : null
}

const toSec = (s) => {
  const m = s.match(/(\d+):(\d\d)\.(\d\d)/)
  return m ? +m[1] * 60 + +m[2] + +m[3] / 100 : null
}

// 预览总时长（底部 "00:15.00 / 01:00.00"）
export async function totalSeconds(page) {
  const t = await page.getByText(/^\d\d:\d\d\.\d\d \/ \d\d:\d\d\.\d\d$/).first().textContent().catch(() => '')
  const parts = (t || '').split('/')
  return parts[1] ? toSec(parts[1]) : 60
}

// 第一句歌词的时间（Lyrics 标签页 Scene 1 旁边的 "00:13.33 - 00:17.96"）
export async function firstLyric(page) {
  const t = await page.getByText(/^\d\d:\d\d\.\d\d - \d\d:\d\d\.\d\d$/).first().textContent().catch(() => '')
  const [a, b] = (t || '').split('-')
  return a && b ? [toSec(a), toSec(b)] : [10, 14]
}

// 点底部时间轴，把预览拖到 sec 秒（时间轴从 x=0 铺到 x≈1910）
export async function seek(page, sec) {
  const total = await totalSeconds(page)
  await page.mouse.click(Math.max(2, Math.round((sec / total) * 1910)), 908)
  await page.waitForTimeout(1200)
}

// 返回第一句歌词开始的秒数（记进 steps.json，成片片段从这里开始放）
export async function seekToFirstLyric(page) {
  const [a, b] = await firstLyric(page)
  await seek(page, a + Math.min(1.5, (b - a) / 2))
  return a
}

// 创作页：上传 → （可选）截到 endSec 秒 → 生成 → 等编辑器。不截图。
export async function quickProject(page, {song, endSec = null, startSec = null}) {
  await page.goto(`${BASE}/create`, {waitUntil: 'networkidle'})
  await page.locator('input[type=file]').first().setInputFiles(song)
  await page.getByRole('heading', {name: 'Song uploaded'}).waitFor({timeout: 180000})
  if (startSec) await setStart(page, startSec)
  if (endSec) await setEnd(page, endSec)
  const gen = page.getByRole('button', {name: /^Generate/})
  await waitEnabled(page, gen)
  await gen.scrollIntoViewIfNeeded()
  await gen.click()
  await page.waitForURL(/\/creations\/[^/]+\/preview/, {timeout: 180000})
  const id = projectIdFromUrl(page.url())
  await waitEditor(page)
  return id
}

export async function setStart(page, startSec) {
  const start = page.locator('label:has-text("Start") input')
  await start.click()
  await start.press('ControlOrMeta+a')
  await start.pressSequentially(String(startSec), {delay: 80})
  await start.press('Tab')
  await page.waitForTimeout(800)
}

export async function setEnd(page, endSec) {
  const end = page.locator('label:has-text("End") input')
  await end.click()
  await end.press('ControlOrMeta+a')
  await end.pressSequentially(String(endSec), {delay: 80})
  await end.press('Tab')
  await page.waitForTimeout(800)
}

export async function waitEnabled(page, loc, seconds = 90) {
  await loc.waitFor({timeout: seconds * 1000})
  for (let i = 0; i < seconds && !(await loc.isEnabled().catch(() => false)); i++) await page.waitForTimeout(1000)
}

// Agent 页：附上歌 → 发歌词 → 卡片里选"用我的歌词" → 确认 → 进编辑器。不截图（第 3 条自己写带截图的版本）。
export async function agentProject(page, {song, lyrics, full = true, endSec = null}) {
  await page.goto(`${BASE}/agent`, {waitUntil: 'networkidle'})
  const fresh = page.getByRole('button', {name: 'New conversation'}).first()
  if (await fresh.isVisible().catch(() => false)) await fresh.click()
  await page.waitForTimeout(1500)
  await page.locator('input[type=file]').first().setInputFiles(song)
  const box = page.getByPlaceholder(/paste lyrics/i).first()
  await box.fill(lyrics)
  await page.getByRole('button', {name: 'Send'}).click()
  await fillAgentCard(page, {lyrics, full, endSec})
  await page.getByRole('button', {name: 'Confirm generation'}).click()
  return await openAgentProject(page)
}

export async function fillAgentCard(page, {lyrics, full, endSec}) {
  await page.getByRole('heading', {name: 'Confirm your lyric video'}).waitFor({timeout: 120000})
  await page.getByRole('combobox', {name: 'Lyric source'}).selectOption({label: 'Use my provided lyrics'})
  await page.getByRole('textbox', {name: 'Lyrics to use'}).fill(lyrics)
  const sw = page.getByRole('switch', {name: 'Use the entire audio without trimming'})
  if (full && (await sw.getAttribute('aria-checked')) !== 'true') await sw.click()
  if (!full && endSec) {
    const end = page.getByRole('button', {name: 'Decrease end time'}).last().locator('xpath=following::input[1]')
    await end.scrollIntoViewIfNeeded()
    await end.click()
    await end.press('ControlOrMeta+a')
    await end.pressSequentially(String(endSec), {delay: 80})
    await end.press('Tab')
  }
  await page.waitForTimeout(800)
}

// 确认后卡片上会出 "View task in workspace" / "Open preview and editor"，取它的链接直接打开编辑器
export async function openAgentProject(page) {
  const link = page.getByRole('link', {name: /View task in workspace|Open preview and editor/}).first()
  await link.waitFor({timeout: 300000})
  const href = await link.getAttribute('href')
  const id = href && projectIdFromUrl(href)
  if (!id) throw new Error(`没拿到项目链接：${href}`)
  await page.goto(`${BASE}/creations/${id}/preview`, {waitUntil: 'networkidle'})
  await waitEditor(page)
  return id
}

// 点导出 → 等 Exports 里出现下载链接 → 下载到 file
export async function exportAndDownload(page, file, {log = console.log} = {}) {
  const btn = page.getByRole('button', {name: /^(Export video|Download MP4)$/}).first()
  await btn.click()
  await page.waitForTimeout(2500)
  await page.keyboard.press('Escape')
  return await waitDownload(page, file, {log})
}

// 已经点过导出：去 Exports 等下载链接出现，然后下载
export async function waitDownload(page, file, {log = console.log} = {}) {
  await tab(page, 'Exports').click()
  let href = null
  for (let i = 0; i < 120 && !href; i++) {
    const l = page.getByRole('link', {name: /^Download · Version/}).first()
    if (await l.isVisible().catch(() => false)) href = await l.getAttribute('href')
    else await page.waitForTimeout(10000)
  }
  if (!href) throw new Error('导出 20 分钟还没完成')
  const res = await page.request.get(`${BASE}${href}`, {timeout: 600000})
  if (!res.ok()) throw new Error(`下载失败 ${res.status()}`)
  await writeFile(file, await res.body())
  log('downloaded', file)
  return href
}

// 修正自动识别听错的词：逐个场景找单词输入框，值（去掉标点、小写）等于 wrong 的改成 right，然后 Save。最后回到第一个场景。
export async function fixWords(page, fixes, {log = console.log} = {}) {
  if (!fixes || !Object.keys(fixes).length) return
  await tab(page, 'Lyrics').click()
  const prev = page.getByRole('button', {name: 'Previous scene'}).first()
  const next = page.getByRole('button', {name: 'Next scene'}).first()
  const toFirst = async () => {
    for (let i = 0; i < 80 && (await prev.isEnabled().catch(() => false)); i++) {
      await prev.click()
      await page.waitForTimeout(250)
    }
  }
  await toFirst()
  for (let s = 0; s < 80; s++) {
    let changed = false
    const inputs = page.locator('input[aria-label$=" text"]')
    const n = await inputs.count()
    for (let i = 0; i < n; i++) {
      const el = inputs.nth(i)
      const v = (await el.inputValue().catch(() => '')) || ''
      const core = v.replace(/[^\p{L}\p{N}']/gu, '').toLowerCase()
      const right = fixes[core]
      if (right) {
        const tail = v.match(/[^\p{L}\p{N}']+$/u)?.[0] || ''
        await el.fill(right + tail)
        changed = true
        log('fixed', v, '→', right + tail)
      }
    }
    if (changed) {
      const save = page.getByRole('button', {name: 'Save', exact: true})
      if (await save.isEnabled().catch(() => false)) {
        await save.click()
        await page.waitForTimeout(1500)
      }
    }
    if (!(await next.isEnabled().catch(() => false))) break
    await next.click()
    await page.waitForTimeout(400)
  }
  await toFirst()
}
