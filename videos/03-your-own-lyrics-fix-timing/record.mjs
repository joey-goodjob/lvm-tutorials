// 第 3 条：Auto Lyrics vs Your Own Lyrics (+ Fix Timing) —— Agent 里粘贴自己的歌词 → 确认 → 编辑器里修时间轴
import {fillAgentCard, openAgentProject, seekToFirstLyric, tab} from '../../scripts/flows.mjs'
import {recorder} from '../../scripts/recorder.mjs'
import {songFile} from '../../scripts/song.mjs'

const VIDEO = '03-your-own-lyrics-fix-timing'
const SONG = await songFile()
// 歌的前 53.5 秒实际唱到的歌词（主歌 1 + 导歌 + 副歌）
const LYRICS = `Woke up with the city humming in my chest
Laces tight, I'm leaving all the rest
Every red light turning into green
Feels like I'm the main thing in the scene
Turn it up, turn it up, let it shake the floor
Hands up high, we were made for more
We run it back tonight, we run it back tonight
Under the golden lights, we're burning bright
Every heartbeat louder than the crowd
We run it back tonight, singing out loud`
const r = await recorder(VIDEO)
const {page, log} = r

await r.goto('/create')
await r.shot('create', {agent: page.getByRole('link', {name: 'Lyric video Agent'}).first()})

await r.goto('/agent')
const fresh = page.getByRole('button', {name: 'New conversation'}).first()
if (await fresh.isVisible().catch(() => false)) await fresh.click()
await page.waitForTimeout(1500)
const box = page.getByPlaceholder(/paste lyrics/i).first()
await r.shot('agent', {add: page.getByRole('button', {name: 'Add music'}).first(), box})
await page.locator('input[type=file]').first().setInputFiles(SONG)
await box.fill(LYRICS)
await r.shot('agent-filled', {box, send: page.getByRole('button', {name: 'Send'})})
await page.getByRole('button', {name: 'Send'}).click()

await fillAgentCard(page, {lyrics: LYRICS, full: false, endSec: 53.5})
const source = page.getByRole('combobox', {name: 'Lyric source'})
await source.scrollIntoViewIfNeeded()
await r.shot('card-source', {source, lyricsBox: page.getByRole('textbox', {name: 'Lyrics to use'})})
const confirm = page.getByRole('button', {name: 'Confirm generation'})
await confirm.scrollIntoViewIfNeeded()
await r.shot('card-confirm', {confirm})
await confirm.click()
const projectId = await openAgentProject(page)
log('project', projectId)

const firstLyricSec = await seekToFirstLyric(page)
await r.shot('editor', {scene: page.getByText(/^Scene 1/).first()}, {settle: 2000})
await r.shot('play', {play: page.getByRole('button', {name: 'Play lyrics'})})
const chip = page.getByRole('button', {name: 'city', exact: true}).first()
await r.shot('chips', {chip})
const inc = page.locator('button[aria-label="city start frame increase"]').first()
await r.shot('nudge', {inc})
await inc.click()
await page.waitForTimeout(300)
await inc.click()
await r.shot('nudged', {start: page.locator('input[aria-label="city start frame"]').first()})
await r.shot('edit', {text: page.locator('input[aria-label="city text"]').first()})
const saveNext = page.getByRole('button', {name: 'Save & Next'})
await r.shot('save', {saveNext})
await page.getByRole('button', {name: 'Save', exact: true}).click().catch(() => {})
await page.waitForTimeout(1500)
const lrc = page.getByRole('button', {name: 'LRC', exact: true}).first()
await lrc.scrollIntoViewIfNeeded()
await r.shot('lrc', {lrc, srt: page.getByRole('button', {name: 'SRT', exact: true}).first()})
await r.done({projectId, firstLyric: firstLyricSec})
