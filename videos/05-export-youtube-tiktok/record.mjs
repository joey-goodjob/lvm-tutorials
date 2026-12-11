// 第 5 条：Export for YouTube, TikTok & Shorts —— 16:9 / 9:16 / 1:1、导出、版本、水印、Release Kit、下载
import {waitDownload, fixWords, quickProject, seekToFirstLyric, tab} from '../../scripts/flows.mjs'
import {recorder} from '../../scripts/recorder.mjs'
import {SONG_FIXES, songFile} from '../../scripts/song.mjs'

const VIDEO = '05-export-youtube-tiktok'
const SONG = await songFile()
const r = await recorder(VIDEO)
const {page, log} = r
const ratio = (n) => page.getByRole('button', {name: n}).first()

const projectId = await quickProject(page, {song: SONG, endSec: 60})
await fixWords(page, SONG_FIXES, {log})
const firstLyricSec = await seekToFirstLyric(page)
await r.shot('ratio-16', {r16: ratio('16:9')}, {settle: 2000})
await ratio('9:16').click()
await r.shot('ratio-916', {r916: ratio('9:16')}, {settle: 2500})
await ratio('1:1').click()
await r.shot('ratio-11', {r11: ratio('1:1')}, {settle: 2500})
await ratio('9:16').click()
await page.waitForTimeout(2000)
const exportBtn = page.getByRole('button', {name: /^(Export video|Download MP4)$/}).first()
await r.shot('export', {export: exportBtn})
await exportBtn.click()
await page.waitForTimeout(2500)
await r.shot('exporting', {dialog: page.getByText('Preparing your video').first()})
await page.keyboard.press('Escape')
await tab(page, 'Exports').click()
await r.shot('exports-tab', {versions: page.getByText('Export versions').first()})

const file = `public/${VIDEO}/result.mp4`
await waitDownload(page, file, {log})
await r.shot('exported', {download: page.getByRole('link', {name: /^Download · Version/}).first()}, {settle: 1500})
await r.shot('release-kit', {kit: page.getByText('Release Kit', {exact: true}).first()})
await page.getByRole('switch', {name: 'Watermark'}).click()
await page.waitForTimeout(1500)
await r.shot('watermark', {dialog: page.getByRole('heading', {name: /without a watermark/}).first()})
await r.done({projectId, firstLyric: firstLyricSec})
