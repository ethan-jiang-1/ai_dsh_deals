// Three pure-SVG Minke whale logo directions (+ legacy ledger icon baseline) on a 36x36 viewBox.
export type LogoId = 'L1' | 'L2' | 'L3' | 'legacy'
export type BrandLabelId = 'minke-zh' | 'minke-only' | 'zh-only'

export interface LogoSpec {
  readonly id: LogoId
  readonly name: string
  readonly shortName: string
  readonly pitch: string
  readonly bestFor: string
}

export const MINKE_LOGOS: readonly LogoSpec[] = [
  {
    id: 'L1',
    name: 'L1 · 极简线条小须鲸',
    shortName: 'L1 线条鲸',
    pitch: '延续 DSH 极简细描边语言：尖吻流线轮廓 + 小须鲸标志性青绿鳍带 + 微弧水线。',
    bestFor: '16–24px 侧栏极轻盈耐看，与暗/亮主题原生线条图标完全同频。',
  },
  {
    id: 'L2',
    name: 'L2 · 蓝青几何徽章',
    shortName: 'L2 几何徽章',
    pitch: '蓝青渐变圆角底 + 跃出微弧水面的白色几何小须鲸剪影，斜切鳍带凸显层次。',
    bestFor: '36px 插件图标与 76px README Hero 视觉冲击力与品牌识别度最强。',
  },
  {
    id: 'L3',
    name: 'L3 · M×鲸尾极简图腾',
    shortName: 'L3 M×鲸尾',
    pitch: '将首字母 M 与跃升的小须鲸双尾鳍融为对称几何图腾，克制利落、零卡通感。',
    bestFor: 'Linear / Vercel 风格工具美学，16px 极小尺寸与 56px 窄轨最锐利不糊。',
  },
] as const

let gradSeq = 0

export function renderMinkeLogoSvg(id: LogoId, size = 24): string {
  const s = Number(size) || 24
  const gid = `mk-g-${++gradSeq}`

  if (id === 'L1') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 36 36" fill="none" aria-hidden="true">
  <path d="M5.5 20.8C8.8 12.2 18.6 10.6 24.8 16.4C26.4 14.3 29.1 12.2 31.4 11.8C30.4 14.4 29.5 16.4 28.4 17.8C29.8 19.3 30.8 21.1 31.2 22.8C28.8 22.4 26.6 21.2 25.1 19.8C20.5 23.6 12.2 24.4 5.5 20.8Z" stroke="#3B82F6" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round"/>
  <path d="M13.8 19.6C16.2 17.4 19.0 17.2 20.8 18.5" stroke="#14B8A6" stroke-width="2.2" stroke-linecap="round"/>
  <circle cx="10.4" cy="18.3" r="1.25" fill="#14B8A6"/>
  <path d="M7.5 27.6C13.8 25.8 22.2 25.8 28.5 27.6" stroke="#14B8A6" stroke-width="1.8" stroke-linecap="round" opacity="0.88"/>
</svg>`
  }

  if (id === 'L2') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 36 36" fill="none" aria-hidden="true">
  <defs>
    <linearGradient id="${gid}" x1="2" y1="2" x2="34" y2="34" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#3B82F6"/>
      <stop offset="62%" stop-color="#1D4ED8"/>
      <stop offset="100%" stop-color="#0F766E"/>
    </linearGradient>
  </defs>
  <rect x="2" y="2" width="32" height="32" rx="9" fill="url(#${gid})"/>
  <path d="M7.2 21.8C9.8 13.4 18.4 11.4 24.3 16.2C25.8 14.0 28.2 12.0 30.2 11.5C29.4 14.0 28.6 15.9 27.7 17.3C29.0 18.7 29.8 20.3 30.1 21.8C27.9 21.5 25.9 20.4 24.6 19.2C20.2 23.0 13.1 24.1 7.2 21.8Z" fill="#FFFFFF"/>
  <path d="M14.2 19.6L18.8 17.3" stroke="#14B8A6" stroke-width="2.3" stroke-linecap="round"/>
  <circle cx="11.2" cy="18.6" r="1.15" fill="#1D4ED8"/>
  <path d="M8.5 27.2C14.2 25.4 21.8 25.4 27.5 27.2" stroke="#5EEAD4" stroke-width="2.0" stroke-linecap="round"/>
</svg>`
  }

  if (id === 'L3') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 36 36" fill="none" aria-hidden="true">
  <path d="M6.8 26.5V12.2C6.8 10.6 8.7 9.8 9.9 10.9L18 18.4L26.1 10.9C27.3 9.8 29.2 10.6 29.2 12.2V26.5" stroke="#3B82F6" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M18 18.2V12.6C18 9.8 15.3 7.6 12.2 7.8C13.8 9.7 15.6 10.8 18 11.4C20.4 10.8 22.2 9.7 23.8 7.8C20.7 7.6 18 9.8 18 12.6Z" fill="#14B8A6"/>
  <path d="M11.2 26.5H24.8" stroke="#14B8A6" stroke-width="2.1" stroke-linecap="round"/>
</svg>`
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 36 36" fill="none" aria-hidden="true">
  <path d="M10 6.5h15.5A2.5 2.5 0 0 1 28 9v18a2.5 2.5 0 0 1-2.5 2.5H10A2.5 2.5 0 0 1 7.5 27V9A2.5 2.5 0 0 1 10 6.5Z" stroke="#2563EB" stroke-width="1.8" stroke-linejoin="round"/>
  <path d="M12.5 6.5v23" stroke="#1D4ED8" stroke-width="1.8"/>
  <path d="M16.5 13h7.5M16.5 18h7.5M16.5 23h5" stroke="#0F766E" stroke-width="1.8" stroke-linecap="round"/>
  <circle cx="15.4" cy="9.7" r="1" fill="#0F766E"/>
</svg>`
}
