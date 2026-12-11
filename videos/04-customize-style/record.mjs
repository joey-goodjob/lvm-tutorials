// 第 4 条：Customize Your Lyric Video Style —— 12 种歌词样式、字体、颜色、大小、发光、背景图、动态背景
import {exportAndDownload, fixWords, quickProject, seekToFirstLyric, tab} from '../../scripts/flows.mjs'
import {PREVIEW_BOX, recorder} from '../../scripts/recorder.mjs'
import {SONG_FIXES, songFile} from '../../scripts/song.mjs'

const VIDEO = '04-customize-style'
const SONG = await songFile()
const r = await recorder(VIDEO)
const {page, log} = r
const safe = async (label, fn) => { try { await fn() } catch (e) { log('!', label, e.message.split('\n')[0]) } }

const projectId = await quickProject(page, {song: SONG, endSec: 60})
await fixWords(page, SONG_FIXES, {log})
const firstLyricSec = await seekToFirstLyric(page)
await r.shot('editor', {font: tab(page, 'Font')}, {settle: 2000})

await tab(page, 'Font').click()
await r.shot('font', {presets: page.getByText('Lyric style', {exact: true}).first(), more: page.getByRole('button', {name: 'More'}).first()})
await safe('more', async () => {
  await page.getByRole('button', {name: 'More'}).first().click()
  await r.shot('styles', {neon: page.getByRole('button', {name: /Neon pulse/}).first()})
  await page.getByRole('button', {name: /Neon pulse/}).first().click()
  await r.shot('style-neon', {preview: PREVIEW_BOX}, {settle: 2500})
  await page.getByRole('button', {name: 'Show less'}).first().click().catch(() => {})
})
await safe('typeface', async () => {
  const tf = page.getByRole('button', {name: 'Typeface'})
  await tf.scrollIntoViewIfNeeded()
  await tf.click()
  await r.shot('typeface', {option: page.getByRole('option', {name: 'Bebas Neue'}).first()})
  await page.getByRole('option', {name: 'Bebas Neue'}).first().click()
  await r.shot('typeface-done', {typeface: page.getByRole('button', {name: 'Typeface'}), preview: PREVIEW_BOX}, {settle: 2000})
})
await safe('color', async () => {
  const c = page.locator('input[aria-label="Color"]').first()
  await c.scrollIntoViewIfNeeded()
  await c.click()
  await c.press('ControlOrMeta+a')
  await c.pressSequentially('#7cf3ff', {delay: 60})
  await c.press('Enter')
  await r.shot('color', {color: c, preview: PREVIEW_BOX}, {settle: 2000})
})
await safe('size', async () => {
  const sz = page.locator('input[aria-label="Size value"]').first()
  await sz.scrollIntoViewIfNeeded()
  await sz.click()
  await sz.press('ControlOrMeta+a')
  await sz.pressSequentially('92', {delay: 60})
  await sz.press('Enter')
  await r.shot('size', {size: sz}, {settle: 2000})
})
await safe('glow', async () => {
  const g = page.locator('button[aria-label="Glow"]').first()
  await g.scrollIntoViewIfNeeded()
  await r.shot('glow', {glow: g})
  await g.click()
  await r.shot('glow-done', {preview: PREVIEW_BOX}, {settle: 2000})
})

await tab(page, 'Picture').click()
await r.shot('picture', {neon: page.getByRole('button', {name: 'Neon', exact: true}).first(), library: page.getByRole('button', {name: /Library/}).first()})
await safe('neon', async () => {
  await page.getByRole('button', {name: 'Neon', exact: true}).first().click()
  await page.waitForTimeout(2000)
  let pick = null
  for (let i = 0; i < (await page.locator('button:has(img)').count()); i++) {
    const b = await page.locator('button:has(img)').nth(i).boundingBox()
    if (b && b.x > 1180 && b.y > 360 && b.y < 520) { pick = page.locator('button:has(img)').nth(i); break }
  }
  if (!pick) throw new Error('no picture')
  await r.shot('picture-neon', {pick})
  await pick.click()
  await r.shot('picture-done', {preview: PREVIEW_BOX}, {settle: 3000})
})
await safe('motion', async () => {
  await page.getByRole('button', {name: /Motion/}).first().click()
  await page.waitForTimeout(2500)
  let pick = null
  const items = page.locator('button:has(img), button:has(video)')
  for (let i = 0; i < (await items.count()); i++) {
    const b = await items.nth(i).boundingBox()
    if (b && b.x > 1180 && b.y > 330 && b.y < 560) { pick = items.nth(i); break }
  }
  if (!pick) throw new Error('no motion item')
  await r.shot('motion', {pick})
  await pick.click()
  await r.shot('motion-done', {preview: PREVIEW_BOX}, {settle: 4000})
})

await exportAndDownload(page, `public/${VIDEO}/result.mp4`, {log})
await r.done({projectId, firstLyric: firstLyricSec})
