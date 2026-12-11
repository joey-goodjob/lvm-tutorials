# lvm-tutorials

lyricvideomaker.app 的 YouTube 视频：5 条教学视频 + 5 条歌词视频，每天发 1 条。

- 画面：GitHub Actions 里用 Playwright 登录测试账号 claude02，在真网站上操作并录屏
- 成片：每条一个 Release，附 mp4、封面、`youtube.json`（标题 / 描述 / 标签 / 章节）
- 上传 YouTube：Mac mini 的自动任务负责，传完回写 Notion「视频发布 → LVM 视频清单」
- 本机（低配服务器）只写代码，不渲染

## 工作流（全部手动触发）

| workflow | 作用 |
|---|---|
| `explore.yml` | 摸底：截图页面、导出按钮和输入框（explore 不扣积分；explore2 会生成一次） |
| `render.yml` | 出片：录屏 → 配音 → 合成 → 发 Release（每次录屏会生成一个新项目，约 20–40 积分） |

## 一条视频的文件

```
videos/<视频>/script.json   文案：每个场景用哪张截图、光标点哪、配音说什么、YouTube 标题描述标签
videos/<视频>/record.mjs    录屏：在真网站上走一遍流程，每步截图并记下按钮位置
```

Release 里给 Mac mini 的文件：`<视频>.mp4`、`thumbnail.png`、`captions.srt`、`youtube.json`。

## 配置

- Secrets：`LVM_TEST_EMAIL`、`LVM_TEST_PASSWORD`
- Variables：`SONG_URL`（教学用的歌：Blue Ticket Stub，Suno 生成）

## 每日上传

Mac mini 每天上传 1 条，提示词见 [UPLOAD_PROMPT.md](UPLOAD_PROMPT.md)。进度记在 Notion「网站运营 → 视频发布 → LVM 视频清单」。

## 现在有的视频（Releases）

| 目录 | 内容 |
|---|---|
| 01-how-to-make | 教学：3 分钟做歌词视频（总流程） |
| 02-suno-to-lyric-video | 教学：Suno 歌转歌词视频 |
| 03-your-own-lyrics-fix-timing | 教学：修歌词和时间轴、下载 LRC/SRT |
| 04-customize-style | 教学：样式、字体、颜色、背景 |
| 05-export-youtube-tiktok | 教学：16:9 / 9:16 / 1:1 导出 |
| 06-run-it-back-tonight-lyrics | 歌词视频：Run It Back Tonight（原创歌） |
| 07-last-rep-standing-lyrics | 歌词视频：Last Rep Standing（原创健身说唱） |
| 08-one-shot-left-lyrics | 歌词视频：One Shot Left（原创逆袭说唱） |
| 09-thunder-in-my-veins-lyrics | 歌词视频：Thunder in My Veins（原创体育场摇滚） |
| 10-switch-the-beat-lyrics | 歌词视频：Switch the Beat（原创 Trap） |

歌词视频的配置写法见 `videos/06-run-it-back-tonight-lyrics/script.json`（`type: "lyric"`，`song.url` 指向音频，`look` 定样式背景，`fixes` 修识别错的词）。
**有版权的热门歌不要放进这个公开仓库或它的 Releases。**
