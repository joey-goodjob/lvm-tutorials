import React from 'react'
import {Composition} from 'remotion'
import {Thumbnail} from './Thumbnail'
import {Tutorial} from './Tutorial'
import type {Timeline} from './types'

const EMPTY: Timeline = {fps: 30, totalFrames: 90, title: 'Empty', scenes: []}

export const RemotionRoot: React.FC = () => (
  <>
  <Composition
    id="Tutorial"
    component={Tutorial}
    fps={30}
    width={1920}
    height={1080}
    durationInFrames={90}
    defaultProps={{timeline: EMPTY}}
    // 时长跟着 timeline 走：渲染时用 --props=out/<视频>/props.json 传进来
    calculateMetadata={({props}) => ({durationInFrames: Math.max(1, props.timeline.totalFrames), props})}
  />
  <Composition id="Thumbnail" component={Thumbnail} fps={30} width={1280} height={720} durationInFrames={1} defaultProps={{timeline: EMPTY}} />
  </>
)
