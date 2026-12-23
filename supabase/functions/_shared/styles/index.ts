// 작품(앞부분)마다 화풍을 하나씩 고정한다.
// 새 작품을 넣을 때: 이 폴더에 <작품 id>.ts 를 만들고 아래 STYLES 에 같은 id 로 올린다.
import { notebook } from './notebook.ts'

export type Style = {
  text: string // 화풍·등장인물 설명 (영어). 모든 그림에 그대로 붙는다.
  refType: string
  ref: string // 기준 그림 (base64)
}

const STYLES: Record<string, Style> = { notebook }
const DEFAULT = 'notebook'

// 방에 붙은 작품의 화풍. 앞부분이 없는 방은 기본 화풍을 쓴다.
export const styleFor = (intro: string | null | undefined): Style => STYLES[intro ?? ''] ?? STYLES[DEFAULT]
