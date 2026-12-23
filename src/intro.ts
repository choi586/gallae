import type { Line, Scene } from './types'

// 앞부분: 미리 만들어 둔 짧은 이야기. 끝나면 공통 장면(갈림길)으로 이어진다.
// 글과 그림은 앱에 들어 있고, 방에는 어떤 앞부분을 쓰는지만 적어 둔다.

type IntroScene = { bg: string; fx?: 'flash'; lines: [string, string][] }

export type Intro = {
  id: string
  title: string
  note: string // 선생님에게 보이는 한 줄 설명
  scenes: IntroScene[]
  branch: IntroScene // 갈림길 장면. 방을 만들 때 공통 장면으로 들어간다.
}

const notebook: Intro = {
  id: 'notebook',
  title: '내일의 공책',
  note: '내일 일이 적히는 공책을 주운 두 학생. 끊긴 문장 뒤를 학생들이 이어 써요.',
  scenes: [
    {
      bg: 'p1',
      lines: [
        ['', '금요일 오후 다섯 시. 도서관에는 서윤 혼자 남았다.'],
        ['', '도서부 당번은 반납함을 비우고 문을 잠그면 끝난다.'],
        ['', '반납함 맨 아래에 공책 한 권이 있었다. 바코드도, 이름도 없었다.'],
      ],
    },
    {
      bg: 'p2',
      lines: [
        ['', '첫 장에는 날짜가 적혀 있었다. 다음 주 월요일이었다.'],
        ['공책', '월요일 4교시. 과학실 창문이 깨진다. 다친 사람은 없다.'],
        ['서윤', '누가 장난친 거네.'],
        ['', '서윤은 공책을 분실물 상자에 넣고 불을 껐다.'],
      ],
    },
    {
      bg: 'p3',
      fx: 'flash',
      lines: [
        ['', '월요일 4교시. 쨍그랑.'],
        ['', '야구공 하나가 과학실 바닥을 굴렀다. 다친 사람은 없었다.'],
        ['도현', '와, 운동장에서 여기까지 날아왔어.'],
        ['', '서윤은 대답하지 못했다.'],
      ],
    },
    {
      bg: 'p4',
      lines: [
        ['', '점심시간, 서윤은 도서관으로 뛰었다. 공책은 분실물 상자에 그대로 있었다.'],
        ['', '둘째 장에 글이 생겨 있었다. 금요일에는 분명 빈 종이였다.'],
        ['공책', '화요일 아침. 2학년 3반 화분 하나가 없어진다.'],
        ['도현', '뭐야, 그 공책?'],
        ['서윤', '내일 일이 적혀 있어.'],
      ],
    },
    {
      bg: 'p5',
      lines: [
        ['', '화요일 아침. 창가의 화분 자리 하나가 비어 있었다.'],
        ['도현', '진짜네. 누가 쓰는 거야, 이걸?'],
        ['', '서윤은 셋째 장을 펼쳤다.'],
      ],
    },
  ],
  branch: {
    bg: 'p6',
    lines: [
      ['공책', '수요일 방과 후. 이 공책을 가진 사람은'],
      ['', '문장은 거기서 끊겨 있었다. 그 아래는 빈 종이였다.'],
      ['도현', '뒤는? 뒤가 왜 없어?'],
      ['', '서윤은 필통에서 연필을 꺼냈다.'],
    ],
  },
}

export const INTROS: Intro[] = [notebook]

export function findIntro(id: string | null | undefined): Intro | null {
  return INTROS.find((x) => x.id === id) ?? null
}

const toLines = (lines: [string, string][]): Line[] => lines.map(([speaker, text]) => ({ speaker, text }))

const INTRO_PREFIX = 'intro:'
export const isIntroScene = (sceneId: string) => sceneId.startsWith(INTRO_PREFIX)

// 앞부분을 장면 목록으로 바꾼다. 마지막 장면은 after(공통 장면)로 이어진다.
export function introScenes(intro: Intro, after: string): Scene[] {
  const id = (i: number) => `${INTRO_PREFIX}${intro.id}:${i}`
  return intro.scenes.map((s, i) => ({
    id: id(i),
    title: '',
    bg: { kind: 'preset', id: s.bg },
    char: null,
    char_position: 'center',
    lines: toLines(s.lines),
    buttons: [],
    is_ending: false,
    next: i < intro.scenes.length - 1 ? id(i + 1) : after,
    fx: s.fx,
  }))
}

// 방을 만들 때 공통 장면에 넣을 내용
export function branchScene(intro: Intro): Pick<Scene, 'title' | 'bg' | 'char' | 'char_position' | 'lines'> {
  return {
    title: '공통 장면',
    bg: { kind: 'preset', id: intro.branch.bg },
    char: null,
    char_position: 'center',
    lines: toLines(intro.branch.lines),
  }
}
