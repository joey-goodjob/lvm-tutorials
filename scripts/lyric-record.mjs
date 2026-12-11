// 歌词视频：整首歌 → 生成（有歌词就用 Agent 的"用我的歌词"，否则自动识别）→ 套样式和背景 → 导出 → 下载成片
// 用法：node scripts/lyric-record.mjs <视频>
import {readFile, writeFile} from 'node:fs/promises'
import {agentProject, exportAndDownload, fixWords, quickProject, seekToFirstLyric, tab} from './flows.mjs'
import {PREVIEW_BOX, recorder} from './recorder.mjs'

const VIDEO = process.argv[2]
const script = JSON.parse(await readFile(`videos/${VIDEO}/script.json`, 'utf8'))
const {song, look = {}} = script
const SONG = `out/${song.file}`
const res = await fetch(song.url)
if (!res.ok) throw new Error(`歌下载失败 ${res.status}`)
await writeFile(SONG, Buffer.from(await res.arrayBuffer()))

const r = await recorder(VIDEO)
const {page, log} = r
const safe = async (label, fn) => { try { await fn() } catch (e) { log('!', label, e.message.split('\n')[0]) } }

// 有歌词先用"用我的歌词"（字一个不差）；对齐失败就退回自动识别
let projectId = null
if (script.lyrics) {
  try {
    projectId = await agentProject(page, {song: SONG, lyrics: script.lyrics, full: true})
  } catch (e) {
    log('! 用自己的歌词失败，改用自动识别：', e.message.split('\n')[0])
  }
}
if (!projectId) projectId = await quickProject(page, {song: SONG})
log('project', projectId)
if (script.fixes) await fixWords(page, script.fixes, {log}) // 自动识别听错的词
// 第一句太长（比如开头一大段重复的口号被识别成一句）：只留前 N 个词，其余删掉
if (script.capFirstScene) await safe('capFirstScene', async () => {
  await tab(page, 'Lyrics').click()
  for (let i = 0; i < 80; i++) {
    const inputs = page.locator('input[aria-label$=" text"]')
    const n = await inputs.count()
    if (n <= script.capFirstScene) break
    const label = await inputs.nth(n - 1).getAttribute('aria-label')
    const word = label.replace(/ text$/, '')
    await page.locator(`button[aria-label="${word.replace(/"/g, '\\"')} actions"]`).last().click()
    await page.getByRole('button', {name: 'Delete word'}).last().click()
    await page.waitForTimeout(300)
  }
  const save = page.getByRole('button', {name: 'Save', exact: true})
  if (await save.isEnabled().catch(() => false)) await save.click()
  await page.waitForTimeout(1500)
  log('first scene capped to', script.capFirstScene, 'words')
})
const firstLyricSec = await seekToFirstLyric(page)

if (look.style) await safe('style', async () => {
  await tab(page, 'Font').click()
  const more = page.getByRole('button', {name: 'More'}).first()
  if (await more.isVisible().catch(() => false)) await more.click()
  await page.getByRole('button', {name: new RegExp(look.style)}).first().click()
  await page.waitForTimeout(2000)
})
if (look.typeface) await safe('typeface', async () => {
  await page.getByRole('button', {name: 'Typeface'}).click()
  await page.getByRole('option', {name: look.typeface}).first().click()
})
if (look.size) await safe('size', async () => {
  const sz = page.locator('input[aria-label="Size value"]').first()
  await sz.scrollIntoViewIfNeeded()
  await sz.click()
  await sz.press('ControlOrMeta+a')
  await sz.pressSequentially(String(look.size), {delay: 60})
  await sz.press('Enter')
})
if (look.glow) await safe('glow', async () => {
  const g = page.locator('button[aria-label="Glow"]').first()
  await g.scrollIntoViewIfNeeded()
  await g.click()
})
if (look.picture) await safe('picture', async () => {
  await tab(page, 'Picture').click()
  if (look.picture.motion) await page.getByRole('button', {name: /Motion/}).first().click()
  if (look.picture.category) await page.getByRole('button', {name: look.picture.category, exact: true}).first().click()
  await page.waitForTimeout(2500)
  const items = page.locator('button:has(img), button:has(video)')
  const want = look.picture.index ?? 0
  let seen = -1
  for (let i = 0; i < (await items.count()); i++) {
    const b = await items.nth(i).boundingBox()
    if (b && b.x > 1180 && b.y > 330 && b.width > 100) {
      seen += 1
      if (seen === want) { await items.nth(i).click(); break }
    }
  }
  await page.waitForTimeout(3000)
})
await r.shot('look', {preview: PREVIEW_BOX}, {settle: 2500})
await exportAndDownload(page, `public/${VIDEO}/result.mp4`, {log})
await r.done({projectId, firstLyric: firstLyricSec})
