// 第 1 条：How to Make a Lyric Video in 3 Minutes —— 上传 → 裁剪 → 生成 → 编辑器 → 导出 → 下载
import {copyFile, writeFile} from 'node:fs/promises'
import {BASE} from '../../scripts/lib.mjs'
import {recorder} from '../../scripts/recorder.mjs'

const VIDEO = '01-how-to-make'
const SONG = 'out/Blue Ticket Stub.mp3'
await copyFile(process.env.SONG_FILE || 'out/song.mp3', SONG)

const r = await recorder(VIDEO)
const {page, log} = r

// 1. 创作页
await r.goto('/create')
await r.shot('create', {
  create: page.getByRole('link', {name: 'Create', exact: true}).first(),
  upload: page.getByRole('button', {name: 'Upload song'}),
  suno: page.getByPlaceholder('Paste a Suno song link'),
})

// 2. 上传
await page.locator('input[type=file]').first().setInputFiles(SONG)
await page.getByRole('heading', {name: 'Song uploaded'}).waitFor({timeout: 120000})
const end = page.locator('label:has-text("End") input')
await r.shot('uploaded', {
  uploaded: page.getByRole('heading', {name: 'Song uploaded'}),
  wave: page.getByRole('button', {name: 'Drag end time'}),
  end,
})

// 3. 裁剪到 60 秒
await end.click()
await end.press('ControlOrMeta+a')
await end.pressSequentially('60', {delay: 80})
await end.press('Tab')
await r.shot('trimmed', {end})

// 4. 生成按钮在首屏下面，先滚过去
const gen = page.getByRole('button', {name: /Generate Preview/})
for (let i = 0; i < 60 && !(await gen.isEnabled().catch(() => false)); i++) await page.waitForTimeout(1000)
await gen.scrollIntoViewIfNeeded()
await r.shot('generate', {generate: gen})
await gen.click()

// 5. 准备页
await page.waitForURL(/\/creations\/[^/]+\/preview/, {timeout: 120000})
const projectId = page.url().match(/creations\/([^/]+)\/preview/)[1]
log('project', projectId)
await page.getByText('Lyrics timed').waitFor({timeout: 60000}).catch(() => {})
await r.shot('preparing', {steps: page.getByText('Lyrics timed')}, {settle: 3000})

// 6. 等编辑器出来（Lyrics 标签页出现）
const lyricsTab = page.getByRole('button', {name: 'Lyrics', exact: true}).first()
await lyricsTab.waitFor({timeout: 600000})
await page.waitForTimeout(4000)
await page.mouse.click(480, 908) // 时间轴拖到 15 秒，预览里出现第一句歌词
await r.shot('editor', {
  preview: page.locator('video, canvas').first(),
  lyrics: page.getByText('Lyric', {exact: true}).first(),
  timeline: page.getByRole('button', {name: 'Play'}).first(),
}, {settle: 2000})

// 7. 歌词：第一句和逐词时间
await r.shot('lyrics', {
  scene: page.getByText(/^Scene 1/).first(),
  word: page.locator('input[value="stub"]').first(),
})

// 8. 字体
await page.getByRole('button', {name: 'Font', exact: true}).first().click()
await r.shot('font', {
  styles: page.getByText('Karaoke highlight').first(),
  typeface: page.getByText('Typeface', {exact: true}).first(),
})
// 换成 Karaoke highlight 看效果
await page.getByText('Karaoke highlight').first().click().catch((e) => log('karaoke', e.message))
await r.shot('font-karaoke', {styles: page.getByText('Karaoke highlight').first()}, {settle: 2500})

// 9. 背景图
await page.getByRole('button', {name: 'Picture', exact: true}).first().click()
await r.shot('picture', {library: page.getByRole('button', {name: /Library/}).first()})
// 点资料库第一行第一张（深色山景，歌词看得清）
const libImgs = page.locator('button:has(img)')
const count = await libImgs.count()
log('library buttons', count)
let picked = null
for (let i = 0; i < count; i++) {
  const b = await libImgs.nth(i).boundingBox()
  if (b && b.x > 1180 && b.x < 1370 && b.y > 360 && b.y < 510) { picked = libImgs.nth(i); break }
}
if (picked) {
  await r.shot('picture-pick', {pick: picked})
  await picked.click()
  await r.shot('picture-done', {preview: page.locator('video, canvas').first()}, {settle: 3000})
}

// 10. 竖屏
await page.getByRole('button', {name: '9:16'}).first().click()
await r.shot('vertical', {ratio: page.getByRole('button', {name: '9:16'}).first()}, {settle: 2000})
await page.getByRole('button', {name: '16:9'}).first().click()
await page.waitForTimeout(1500)

// 11. 导出
const exportBtn = page.getByRole('button', {name: /^(Export video|Download MP4)$/}).first()
await r.shot('export', {export: exportBtn})
await exportBtn.click()
await page.waitForTimeout(2500)
await r.shot('exporting', {dialog: page.getByText('Preparing your video').first()})
await page.keyboard.press('Escape')

// 12. 等导出完成，Exports 标签页下载
await page.getByRole('button', {name: 'Exports', exact: true}).first().click()
let href = null
for (let i = 0; i < 80 && !href; i++) {
  const link = page.getByRole('link', {name: /^Download · Version/}).first()
  if (await link.isVisible().catch(() => false)) href = await link.getAttribute('href')
  else await page.waitForTimeout(10000)
}
if (!href) throw new Error('导出 13 分钟还没完成')
const dismiss = page.getByRole('button', {name: 'Dismiss feedback bar'})
if (await dismiss.isVisible().catch(() => false)) await dismiss.click()
await r.shot('exported', {download: page.getByRole('link', {name: /^Download · Version/}).first()}, {settle: 1500})
const res = await page.request.get(`${BASE}${href}`, {timeout: 300000})
if (!res.ok()) throw new Error(`下载失败 ${res.status()}`)
await writeFile(`public/${VIDEO}/result.mp4`, await res.body())
log('result.mp4 saved')

await r.done({projectId})
