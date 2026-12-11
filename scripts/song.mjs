// 把仓库变量 SONG_URL 下好的 out/song.mp3 复制成带歌名的文件（网站上会显示文件名）
import {copyFile} from 'node:fs/promises'
export async function songFile(name = 'Run It Back Tonight.mp3') {
  const dst = `out/${name}`
  await copyFile(process.env.SONG_FILE || 'out/song.mp3', dst)
  return dst
}

// 教学歌 Run It Back Tonight（A 版）自动识别会听错的词：录屏时先改掉再导出
export const SONG_FIXES = {tied: 'tight'}
