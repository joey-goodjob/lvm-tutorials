// 摸底第四轮：Agent 页（粘贴歌词）、编辑器里还没看过的控件。用已有项目，不确认生成，不花积分。
import {copyFile, mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import {BASE, dumpUi, signIn} from './lib.mjs'

const OUT = 'out/explore4'
const ID = process.env.PROJECT_ID
await mkdir(OUT, {recursive: true})
const SONG = 'out/My Song.mp3'
await copyFile(process.env.SONG_FILE || 'out/song.mp3', SONG)
const browser = await chromium.launch()
const ctx = await browser.newContext({viewport: {width: 1920, height: 1080}, locale: 'en-US'})
const page = await ctx.newPage()
let n = 0
async function snap(name) {
  n += 1
  const tag = `${String(n).padStart(2, '0')}-${name}`
  await page.waitForTimeout(1500)
  await page.screenshot({path: `${OUT}/${tag}.png`})
  await dumpUi(page, `${OUT}/${tag}.txt`)
  console.log('snap', tag, page.url())
}
const tryDo = async (label, fn) => { try { await fn() } catch (e) { console.log('!', label, e.message.split('\n')[0]) } }

await signIn(page)

// Agent
await page.goto(`${BASE}/agent`, {waitUntil: 'networkidle'})
await snap('agent')
await tryDo('agent attach', async () => {
  await page.locator('input[type=file]').first().setInputFiles(SONG)
  await page.waitForTimeout(1500)
  const box = page.getByRole('textbox').last()
  await box.fill('Make a lyric video with my own lyrics:\nWoke up with the city humming in my chest\nLaces tight, I\'m leaving all the rest')
  await snap('agent-filled')
  await box.press('Enter')
  await page.waitForTimeout(12000)
  await snap('agent-card')
})

// 编辑器
await page.goto(`${BASE}/creations/${ID}/preview`, {waitUntil: 'networkidle'})
await page.getByRole('button', {name: 'Lyrics', exact: true}).first().waitFor({timeout: 60000})
await page.mouse.click(480, 908)
await tryDo('word menu', async () => {
  await page.getByRole('button', {name: /more|options|actions/i}).first().click()
  await snap('word-menu')
  await page.keyboard.press('Escape')
})
await tryDo('edit word', async () => {
  const w = page.locator('input[value="stub"]').first()
  await w.click()
  await snap('word-focus')
})
await page.getByRole('button', {name: 'Font', exact: true}).first().click()
await snap('font')
await tryDo('more styles', async () => {
  await page.getByText('More', {exact: true}).first().click()
  await snap('font-more')
  await page.keyboard.press('Escape')
})
await tryDo('typeface', async () => {
  await page.getByText('Typeface', {exact: true}).locator('xpath=following::*[self::button or @role="combobox"][1]').click()
  await snap('typeface-open')
  await page.keyboard.press('Escape')
})
await tryDo('scroll font panel', async () => {
  await page.getByText('Effects', {exact: true}).first().scrollIntoViewIfNeeded()
  await snap('font-effects')
})
await page.getByRole('button', {name: 'Picture', exact: true}).first().click()
await tryDo('motion', async () => {
  await page.getByRole('button', {name: /Motion/}).first().click()
  await snap('picture-motion')
})
await page.getByRole('button', {name: 'Exports', exact: true}).first().click()
await snap('exports')
await tryDo('watermark', async () => {
  await page.getByRole('switch', {name: 'Watermark'}).click()
  await snap('watermark-click')
  await page.keyboard.press('Escape')
})
await tryDo('1:1', async () => {
  await page.getByRole('button', {name: '1:1'}).first().click()
  await snap('ratio-1x1')
})
await browser.close()
