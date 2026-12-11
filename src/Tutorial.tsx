import React from 'react'
import {AbsoluteFill, Audio, Img, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame, Easing} from 'remotion'
import {C, fontFamily} from './theme'
import type {Box, Caption, Point, Scene, Timeline} from './types'

const FADE = 8 // 场景之间交叉淡入的帧数
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const
const ease = Easing.bezier(0.45, 0, 0.2, 1)

const center = (b: Box): Point => [b[0] + b[2] / 2, b[1] + b[3] / 2]

export const Tutorial: React.FC<{timeline: Timeline}> = ({timeline}) => (
  <AbsoluteFill style={{background: C.bg, fontFamily}}>
    {timeline.scenes.map((s, i) => (
      <Sequence key={s.id} from={s.from} durationInFrames={s.frames + (i < timeline.scenes.length - 1 ? FADE : 0)} name={s.id}>
        <SceneView scene={s} />
      </Sequence>
    ))}
  </AbsoluteFill>
)

const SceneView: React.FC<{scene: Scene}> = ({scene}) => {
  const f = useCurrentFrame()
  const opacity = interpolate(f, [0, FADE], [0, 1], clamp)
  return (
    <AbsoluteFill style={{opacity}}>
      {scene.kind === 'shot' && <ShotView scene={scene} />}
      {scene.kind === 'clip' && <ClipView scene={scene} />}
      {(scene.kind === 'title' || scene.kind === 'outro') && <TitleView scene={scene} />}
      {scene.kind === 'card' && <CardView scene={scene} />}
      {scene.voice && (
        <Sequence from={4}>
          <Audio src={staticFile(scene.voice)} />
        </Sequence>
      )}
      <Captions captions={scene.captions} top={captionOnTop(scene)} />
    </AbsoluteFill>
  )
}

// 放大后目标落在画面下方时，字幕挪到上面，免得挡住
function captionOnTop(scene: Scene) {
  if (scene.kind !== 'shot' || !scene.target) return false
  const z = scene.zoom ?? 1
  const cy = center(scene.target)[1]
  const oy = Math.min(Math.max(cy, 200), 880)
  const bottom = oy + (scene.target[1] + scene.target[3] - oy) * z
  return bottom > 860
}

const ShotView: React.FC<{scene: Scene}> = ({scene}) => {
  const f = useCurrentFrame()
  const target = scene.target ?? null
  const arrive = Math.min(34, Math.round(scene.frames * 0.4))
  const zoom = scene.zoom ?? 1
  const z = interpolate(f, [6, arrive + 18], [1, zoom], {...clamp, easing: ease})
  const focus: Point = target ? center(target) : [960, 540]
  // 焦点别贴边，放大后画面不会露出外面
  const ox = Math.min(Math.max(focus[0], 300), 1620)
  const oy = Math.min(Math.max(focus[1], 200), 880)
  return (
    <AbsoluteFill style={{overflow: 'hidden'}}>
      <AbsoluteFill style={{transformOrigin: `${ox}px ${oy}px`, transform: `scale(${z})`}}>
        <Img src={staticFile(scene.shot!)} style={{width: 1920, height: 1080}} />
        {target && <Highlight box={target} start={arrive} />}
        {target && <Cursor from={scene.cursorFrom ?? [960, 600]} to={center(target)} arrive={arrive} click={scene.click !== false} />}
      </AbsoluteFill>
    </AbsoluteFill>
  )
}

const Highlight: React.FC<{box: Box; start: number}> = ({box, start}) => {
  const f = useCurrentFrame()
  const a = interpolate(f, [start - 6, start + 6], [0, 1], clamp)
  const pad = 8
  return (
    <div
      style={{
        position: 'absolute',
        left: box[0] - pad,
        top: box[1] - pad,
        width: box[2] + pad * 2,
        height: box[3] + pad * 2,
        borderRadius: 14,
        border: `4px solid ${C.accent}`,
        boxShadow: `0 0 0 9999px rgba(0,0,0,${0.35 * a}), 0 0 32px ${C.accent}`,
        opacity: a,
      }}
    />
  )
}

const Cursor: React.FC<{from: Point; to: Point; arrive: number; click: boolean}> = ({from, to, arrive, click}) => {
  const f = useCurrentFrame()
  const p = interpolate(f, [4, arrive], [0, 1], {...clamp, easing: ease})
  const x = from[0] + (to[0] - from[0]) * p
  const y = from[1] + (to[1] - from[1]) * p
  const press = click ? interpolate(f, [arrive + 2, arrive + 6, arrive + 10], [1, 0.82, 1], clamp) : 1
  const ring = click ? interpolate(f, [arrive + 4, arrive + 22], [0, 1], clamp) : 0
  return (
    <>
      {click && ring > 0 && ring < 1 && (
        <div
          style={{
            position: 'absolute',
            left: to[0] - 40 * ring - 10,
            top: to[1] - 40 * ring - 10,
            width: 80 * ring + 20,
            height: 80 * ring + 20,
            borderRadius: '50%',
            border: `4px solid ${C.accent}`,
            opacity: 1 - ring,
          }}
        />
      )}
      <svg width={44} height={44} viewBox="0 0 24 24" style={{position: 'absolute', left: x - 6, top: y - 3, transform: `scale(${press})`, transformOrigin: '6px 3px', filter: 'drop-shadow(0 3px 6px rgba(0,0,0,.6))'}}>
        <path d="M5 2.5 L5 19.5 L9.6 15.3 L12.6 22 L15.5 20.7 L12.6 14.2 L18.8 14.2 Z" fill="#fff" stroke="#111" strokeWidth={1.3} strokeLinejoin="round" />
      </svg>
    </>
  )
}

const ClipView: React.FC<{scene: Scene}> = ({scene}) => {
  const c = scene.clip!
  return (
    <AbsoluteFill style={{background: '#000'}}>
      <OffthreadVideo src={staticFile(c.src)} startFrom={Math.round(c.startSec * 30)} volume={c.volume} style={{width: 1920, height: 1080, objectFit: 'contain'}} />
    </AbsoluteFill>
  )
}

const TitleView: React.FC<{scene: Scene}> = ({scene}) => {
  const f = useCurrentFrame()
  const rise = interpolate(f, [0, 20], [30, 0], {...clamp, easing: ease})
  const outro = scene.kind === 'outro'
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(1200px 700px at 50% 40%, #1b2236 0%, ${C.bg} 70%)`,
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        color: C.ink,
      }}
    >
      <div style={{transform: `translateY(${rise}px)`, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 28, maxWidth: 1500}}>
        <div style={{display: 'flex', alignItems: 'center', gap: 18}}>
          <Img src={staticFile('brand/icon.png')} style={{width: 72, height: 72}} />
          <span style={{fontSize: 40, fontWeight: 800}}>LyricVideoMaker</span>
        </div>
        <div style={{fontSize: outro ? 84 : 88, fontWeight: 800, lineHeight: 1.1, textWrap: 'balance'} as React.CSSProperties}>{scene.title}</div>
        {scene.subtitle && (
          <div
            style={{
              fontSize: 40,
              fontWeight: 600,
              color: outro ? '#111' : C.muted,
              background: outro ? C.accent : 'transparent',
              padding: outro ? '18px 40px' : 0,
              borderRadius: 18,
            }}
          >
            {scene.subtitle}
          </div>
        )}
      </div>
    </AbsoluteFill>
  )
}

// 说明卡片：标题 + 一步步出现的编号步骤
const CardView: React.FC<{scene: Scene}> = ({scene}) => {
  const f = useCurrentFrame()
  const steps = scene.steps ?? []
  const per = Math.max(12, Math.floor((scene.frames * 0.6) / Math.max(1, steps.length)))
  return (
    <AbsoluteFill style={{background: `radial-gradient(1200px 700px at 50% 35%, #1b2236 0%, ${C.bg} 70%)`, color: C.ink, padding: '120px 220px', gap: 44}}>
      <div style={{fontSize: 64, fontWeight: 800}}>{scene.title}</div>
      <div style={{display: 'flex', flexDirection: 'column', gap: 26}}>
        {steps.map((t, i) => {
          const a = interpolate(f, [8 + i * per, 20 + i * per], [0, 1], clamp)
          return (
            <div key={i} style={{display: 'flex', alignItems: 'center', gap: 28, opacity: a, transform: `translateX(${(1 - a) * 40}px)`}}>
              <div style={{width: 72, height: 72, borderRadius: 36, background: C.accent, color: '#111', fontSize: 38, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0}}>{i + 1}</div>
              <div style={{fontSize: 46, fontWeight: 600}}>{t}</div>
            </div>
          )
        })}
      </div>
    </AbsoluteFill>
  )
}

const Captions: React.FC<{captions: Caption[]; top?: boolean}> = ({captions, top}) => {
  const f = useCurrentFrame()
  const cur = captions.find((c) => f >= c.from && f < c.from + c.frames)
  if (!cur) return null
  return (
    <AbsoluteFill style={{justifyContent: top ? 'flex-start' : 'flex-end', alignItems: 'center', paddingBottom: 54, paddingTop: 54}}>
      <div
        style={{
          maxWidth: 1500,
          padding: '14px 30px',
          borderRadius: 16,
          background: 'rgba(5,9,19,.82)',
          color: '#fff',
          fontSize: 40,
          fontWeight: 600,
          lineHeight: 1.3,
          textAlign: 'center',
        }}
      >
        {cur.text}
      </div>
    </AbsoluteFill>
  )
}
