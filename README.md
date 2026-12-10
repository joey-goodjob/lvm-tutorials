# lvm-tutorials

lyricvideomaker.app 的 YouTube 视频：5 条教学视频 + 5 条歌词视频，每天发 1 条。

- 画面：GitHub Actions 里用 Playwright 登录测试账号 claude02，在真网站上操作并录屏
- 成片：每条一个 Release，附 mp4、封面、`youtube.json`（标题 / 描述 / 标签 / 章节）
- 上传 YouTube：Mac mini 的自动任务负责，传完回写 Notion「视频发布 → LVM 视频清单」
- 本机（低配服务器）只写代码，不渲染

## 工作流（全部手动触发）

| workflow | 作用 |
|---|---|
| `explore.yml` | 摸底：截图页面、导出按钮和输入框，不扣积分 |

## 配置

- Secrets：`LVM_TEST_EMAIL`、`LVM_TEST_PASSWORD`
- Variables：`SONG_URL`（教学用的歌：Blue Ticket Stub，Suno 生成）
