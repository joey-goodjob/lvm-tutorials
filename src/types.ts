// timeline.json 的结构，由 scripts/build-timeline.mjs 生成
export type Box = [number, number, number, number] // x, y, w, h（1920×1080 截图上的像素）
export type Point = [number, number]

export type Caption = {from: number; frames: number; text: string} // 相对场景开头的帧

export type Scene = {
  id: string
  kind: 'title' | 'shot' | 'clip' | 'outro' | 'card'
  from: number
  frames: number
  voice: string | null // public/ 下的路径
  captions: Caption[]
  // shot
  shot?: string
  target?: Box | null
  zoom?: number
  click?: boolean
  cursorFrom?: Point
  // title / outro
  title?: string
  subtitle?: string
  // card：标题 + 编号步骤
  steps?: string[]
  // clip
  clip?: {src: string; startSec: number; volume: number}
}

export type Thumbnail = {lines: string[]; shot: string}

export type Timeline = {fps: number; totalFrames: number; title: string; scenes: Scene[]; thumbnail?: Thumbnail | null}
