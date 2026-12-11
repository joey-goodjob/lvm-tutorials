// 第 3 条：Fix Lyrics & Timing —— 自动识别 → 找到听错的词改掉 → 听一遍 → 微调时间 → 保存 → 下载 LRC/SRT
// （原计划演示 Agent 的"用我的歌词"，但网站这个功能目前 ElevenLabs 对齐 401 失败，先不教）
import {quickProject, seekToFirstLyric} from '../../scripts/flows.mjs'
import {recorder} from '../../scripts/recorder.mjs'
import {songFile} from '../../scripts/song.mjs'

const VIDEO = '03-your-own-lyrics-fix-timing'
const SONG = await songFile()
const r = await recorder(VIDEO)
const {page, log} = r

const projectId = await quickProject(page, {song: SONG, endSec: 60})
const firstLyricSec = await seekToFirstLyric(page)
await r.shot('editor', {scene: page.getByText(/^Scene 1/).first()}, {settle: 2000})
const next = page.getByRole('button', {name: 'Next scene'}).first()
await r.shot('next', {next})
await next.click()
await page.waitForTimeout(1500)

// 第二句里找 "tied"（自动识别听错的词）；万一这次识别对了，就演示点进 "tight"
const inputs = page.locator('input[aria-label$=" text"]')
let word = null
let wrong = false
for (let i = 0; i < (await inputs.count()); i++) {
  const v = ((await inputs.nth(i).inputValue()) || '').toLowerCase()
  if (/^tied/.test(v)) { word = inputs.nth(i); wrong = true; break }
  if (/^tight/.test(v)) word = inputs.nth(i)
}
if (!word) word = inputs.nth(1)
log('misheard word found:', wrong)
await r.shot('wrong', {word, line: page.getByText(/^Scene 2/).first()})
await word.click()
await word.press('ControlOrMeta+a')
await word.pressSequentially('tight,', {delay: 90})
await r.shot('fixed', {word})
const play = page.getByRole('button', {name: 'Play lyrics'})
await r.shot('play', {play})
const chip = page.getByRole('button', {name: 'Laces', exact: true}).first()
await r.shot('chips', {chip})
const inc = page.locator('button[aria-label="Laces start frame increase"]').first()
await r.shot('nudge', {inc})
await inc.click()
await page.waitForTimeout(300)
await r.shot('nudged', {start: page.locator('input[aria-label="Laces start frame"]').first()})
const saveNext = page.getByRole('button', {name: 'Save & Next'})
await r.shot('save', {saveNext})
await page.getByRole('button', {name: 'Save', exact: true}).click().catch(() => {})
await page.waitForTimeout(1500)
await r.shot('timeline', {track: [0, 990, 1920, 30]})
const lrc = page.getByRole('button', {name: 'LRC', exact: true}).first()
await lrc.scrollIntoViewIfNeeded()
await r.shot('lrc', {lrc})
await r.done({projectId, firstLyric: firstLyricSec, misheard: wrong})
