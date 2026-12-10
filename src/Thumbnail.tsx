import React from 'react'
import {AbsoluteFill, Img, staticFile} from 'remotion'
import {C, fontFamily} from './theme'
import type {Timeline} from './types'

// YouTube 缩略图 1280×720：左边大字，右边真实编辑器截图
export const Thumbnail: React.FC<{timeline: Timeline}> = ({timeline}) => {
  const th = timeline.thumbnail
  const lines = th?.lines ?? [timeline.title]
  return (
    <AbsoluteFill style={{background: `radial-gradient(900px 600px at 25% 40%, #1e2740 0%, ${C.bg} 75%)`, fontFamily, overflow: 'hidden'}}>
      {th && (
        <Img
          src={staticFile(th.shot)}
          style={{
            position: 'absolute',
            width: 1920 * 0.52,
            height: 1080 * 0.52,
            left: 560,
            top: 150,
            borderRadius: 18,
            border: `5px solid ${C.accent}`,
            transform: 'rotate(-3deg)',
            boxShadow: '0 30px 80px rgba(0,0,0,.7)',
          }}
        />
      )}
      <div style={{position: 'absolute', left: 56, top: 48, display: 'flex', alignItems: 'center', gap: 14}}>
        <Img src={staticFile('brand/icon.png')} style={{width: 56, height: 56}} />
        <span style={{color: C.ink, fontSize: 34, fontWeight: 800}}>LyricVideoMaker</span>
      </div>
      <div style={{position: 'absolute', left: 56, top: 200, width: 640, display: 'flex', flexDirection: 'column', gap: 6}}>
        {lines.map((l, i) => (
          <div
            key={i}
            style={{
              color: i === 1 ? C.accent : C.ink,
              fontSize: i === 1 ? 118 : 60,
              fontWeight: 800,
              lineHeight: 1.02,
              textShadow: '0 6px 24px rgba(0,0,0,.8)',
              letterSpacing: i === 1 ? -2 : 0,
            }}
          >
            {l}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  )
}
