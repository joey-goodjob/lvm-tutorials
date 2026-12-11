// 第 2 条：Turn Your Suno Song into a Lyric Video —— Suno 链接/下载 → 上传 → 裁剪 → 生成 → 检查歌词 → 样式 → 导出
import {exportAndDownload, fixWords, seekToFirstLyric, setEnd, tab, waitEditor, waitEnabled, projectIdFromUrl} from '../../scripts/flows.mjs'
import {recorder} from '../../scripts/recorder.mjs'
import {SONG_FIXES, songFile} from '../../scripts/song.mjs'

const VIDEO = '02-suno-to-lyric-video'
const SONG = await songFile('Run It Back Tonight (Suno).mp3')
const r = await recorder(VIDEO)
const {page, log} = r

await r.goto('/create')
await r.shot('create', {
  suno: page.getByPlaceholder('Paste a Suno song link'),
  sunoCreate: page.locator('button[type=submit]', {hasText: 'Create'}).first(),
  upload: page.getByRole('button', {name: 'Upload song'}),
})
await page.locator('input[type=file]').first().setInputFiles(SONG)
await page.getByRole('heading', {name: 'Song uploaded'}).waitFor({timeout: 180000})
await r.shot('uploaded', {wave: page.getByRole('button', {name: 'Drag end time'}), end: page.locator('label:has-text("End") input')})
await setEnd(page, 60)
await r.shot('trimmed', {end: page.locator('label:has-text("End") input')})
const gen = page.getByRole('button', {name: /^Generate/})
await waitEnabled(page, gen)
await gen.scrollIntoViewIfNeeded()
await r.shot('generate', {generate: gen})
await gen.click()
await page.waitForURL(/\/creations\/[^/]+\/preview/, {timeout: 180000})
const projectId = projectIdFromUrl(page.url())
await waitEditor(page)
await fixWords(page, SONG_FIXES, {log})
const firstLyricSec = await seekToFirstLyric(page)
await r.shot('editor', {}, {settle: 2000})
await r.shot('lyrics', {scene: page.getByText(/^Scene 1/).first()})
await tab(page, 'Font').click()
await r.shot('font', {styles: page.getByText('Lyric style', {exact: true}).first()})
const exportBtn = page.getByRole('button', {name: /^(Export video|Download MP4)$/}).first()
await r.shot('export', {export: exportBtn})
await exportAndDownload(page, `public/${VIDEO}/result.mp4`, {log})
await r.shot('exported', {download: page.getByRole('link', {name: /^Download · Version/}).first()}, {settle: 1500})
await r.done({projectId, firstLyric: firstLyricSec})
