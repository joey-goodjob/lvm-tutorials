// 把 script.json（文案）+ steps.json（录屏截图和坐标）+ 配音时长 拼成 Remotion 时间轴，
// 顺便生成 YouTube 用的字幕 captions.srt 和 youtube.json（标题 / 描述 / 标签 / 章节）。
// 用法：node scripts/build.mjs <视频>
import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'

const video = process.argv[2]
const FPS = 30
const VOICE_DELAY = 4 // 配音在场景开头晚 4 帧进来
const TAIL = 0.45 // 每句话后面留的停顿（秒）

const script = JSON.parse(await readFile(`videos/${video}/script.json`, 'utf8'))
if (script.type === 'lyric') {
  // 歌词视频：成片就是网站导出的 MP4，这里只出缩略图用的 props 和 youtube.json
  const sf = JSON.parse(await readFile(`public/${video}/steps.json`, 'utf8'))
  const shot = sf.steps[script.thumbnail?.shot || 'look']
  const timeline = {fps: 30, totalFrames: 1, title: script.youtube.title, scenes: [], thumbnail: shot ? {lines: script.thumbnail.lines, shot: shot.file} : null}
  await mkdir(`out/${video}`, {recursive: true})
  await writeFile(`out/${video}/props.json`, JSON.stringify({timeline}))
  await writeFile(`out/${video}/youtube.json`, JSON.stringify({...script.youtube, video_file: `${video}.mp4`, thumbnail_file: 'thumbnail.png', captions_file: null, privacy: 'public', made_for_kids: false}, null, 2))
  console.log('lyric video: props + youtube.json')
  process.exit(0)
}
const stepsFile = JSON.parse(await readFile(`public/${video}/steps.json`, 'utf8'))
const steps = stepsFile.steps
const voice = JSON.parse(await readFile(`public/${video}/voice/manifest.json`, 'utf8'))

const center = (b) => [b[0] + b[2] / 2, b[1] + b[3] / 2]
const scenes = []
const srt = []
const chapters = []
let from = 0
let lastPoint = [960, 600]

for (const s of script.scenes) {
  const kind = s.kind || 'shot'
  if (kind === 'shot' && s.optional && !steps[s.shot] && !(s.fallbackShot && steps[s.fallbackShot])) {
    console.warn(`! 缺截图 ${s.shot}，跳过场景 ${s.id}`)
    continue
  }
  const v = voice[s.id]
  let seconds = v ? v.duration + TAIL + VOICE_DELAY / FPS : s.hold || 2
  if (kind === 'clip') seconds = Math.max(seconds, s.clip.seconds)
  if (kind === 'title' || kind === 'outro' || kind === 'card') seconds = Math.max(seconds, 3.2)
  const frames = Math.max(Math.round(seconds * FPS), kind === 'shot' && s.target ? 64 : 45)

  const scene = {id: s.id, kind, from, frames, voice: v ? v.file : null, captions: []}
  if (v) {
    for (const c of v.captions) {
      const cf = VOICE_DELAY + Math.round(c.start * FPS)
      const ct = VOICE_DELAY + Math.round(c.end * FPS)
      scene.captions.push({from: cf, frames: Math.max(1, ct - cf), text: c.text})
      srt.push({start: (from + cf) / FPS, end: (from + ct) / FPS, text: c.text})
    }
  }
  if (kind === 'shot') {
    let step = steps[s.shot]
    if (!step && s.fallbackShot) {
      console.warn(`! 缺截图 ${s.shot}，改用 ${s.fallbackShot}`)
      step = steps[s.fallbackShot]
    }
    if (!step) throw new Error(`缺截图 ${s.shot}`)
    const target = s.target ? step.targets?.[s.target] ?? null : null
    if (s.target && !target) console.warn(`! ${s.id}: 没找到元素 ${s.target}，这一段不放大、不点`)
    Object.assign(scene, {
      shot: step.file,
      target,
      zoom: target ? s.zoom ?? 1.2 : 1,
      click: s.click !== false,
      cursorFrom: lastPoint,
    })
    if (target) lastPoint = center(target)
  } else if (kind === 'clip') {
    if (!existsSync(`public/${video}/${s.clip.src}`)) throw new Error(`缺成片 ${s.clip.src}`)
    const start = s.clip.atFirstLyric && stepsFile.firstLyric != null ? Math.max(0, stepsFile.firstLyric - 0.8) : s.clip.startSec
    scene.clip = {src: `${video}/${s.clip.src}`, startSec: start, volume: s.clip.volume ?? 1}
  } else {
    Object.assign(scene, {title: s.title, subtitle: s.subtitle, steps: s.steps})
  }
  if (s.chapter) chapters.push({at: from / FPS, title: s.chapter})
  scenes.push(scene)
  from += frames
}

const totalFrames = from
const th = script.thumbnail
const thumbStep = th && (steps[th.shot] || steps[th.fallbackShot])
const thumbnail = th && thumbStep ? {lines: th.lines, shot: thumbStep.file} : null
const timeline = {fps: FPS, totalFrames, title: script.youtube.title, scenes, thumbnail}

// YouTube 章节要求：第一个在 0:00、至少 3 个、每段至少 10 秒；太短的段并到前一段
const ch = []
for (const c of chapters) {
  if (ch.length && c.at - ch[ch.length - 1].at < 10) {
    if (ch.length === 1) ch[0].title = c.title // 片头太短：0:00 直接用后面那段的名字
    continue
  }
  ch.push(c)
}
if (ch.length && totalFrames / FPS - ch[ch.length - 1].at < 10) ch.pop()
const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`
const chapterText = ch.length >= 3 ? '\n\nChapters:\n' + ch.map((c) => `${mmss(c.at)} ${c.title}`).join('\n') : ''

const ts = (t) => {
  const ms = Math.round(t * 1000)
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`
}
const srtText = srt.map((c, i) => `${i + 1}\n${ts(c.start)} --> ${ts(c.end)}\n${c.text}\n`).join('\n')

const youtube = {
  ...script.youtube,
  description: script.youtube.description + chapterText,
  video_file: `${video}.mp4`,
  thumbnail_file: 'thumbnail.png',
  captions_file: 'captions.srt',
  duration_seconds: Math.round(totalFrames / FPS),
  privacy: 'public',
  made_for_kids: false,
}

await mkdir(`out/${video}`, {recursive: true})
await writeFile(`out/${video}/props.json`, JSON.stringify({timeline}))
await writeFile(`out/${video}/captions.srt`, srtText)
await writeFile(`out/${video}/youtube.json`, JSON.stringify(youtube, null, 2))
console.log(`${scenes.length} 个场景，共 ${(totalFrames / FPS).toFixed(1)} 秒`)
console.log(chapterText)
