import {loadFont} from '@remotion/google-fonts/Inter'

export const {fontFamily} = loadFont('normal', {weights: ['400', '600', '800'], subsets: ['latin'], ignoreTooManyRequestsWarning: true})

export const C = {
  bg: '#050913',
  panel: '#11151f',
  ink: '#ffffff',
  muted: '#a3acbf',
  accent: '#ffc21a', // 网站主色（黄）
}
