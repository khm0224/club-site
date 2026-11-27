import { FOCUS } from '../../../components/common/ui'
import { toMs } from '../../../utils/format'

/*
 * 기사 "운송 줄" 공통 모양 — 시안 "Claude outputs/3차_계획서/시안/기사_내운송_통일.html"
 * 내 지원 · 받은 제안 · 지난 운송 · 정산이 같이 씀 (요청 찾기 줄과 같은 배차 콘솔 모양: 모서리 없음 · 900 굵기)
 */

/** 상태 색 5가지만: wait 기다림 · go 진행/확정 · done 끝남 · off 끝났지만 안 함 · bad 문제 */
export const TONE = {
  wait: 'text-amber-800',
  go: 'text-blue-700',
  done: 'text-green-700',
  off: 'text-neutral-600',
  bad: 'text-red-700',
}

// 48px 네모 버튼. 휴대폰(640px 미만)에서 할 일 · 되돌리기 버튼은 남은 폭을 나눠 가짐, 보러 가기 링크는 글자 폭
const BTN = `inline-flex h-12 min-w-24 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-none px-4 text-[16px] leading-6 transition-colors motion-reduce:transition-none disabled:cursor-not-allowed aria-busy:cursor-progress ${FOCUS}`
/** 할 일 (배차 수락 · 수락하기) */
export const BTN_PRIMARY = `${BTN} max-sm:flex-1 bg-neutral-900 font-extrabold text-white hover:bg-neutral-700 active:bg-neutral-800 disabled:bg-neutral-300 disabled:text-neutral-600 disabled:hover:bg-neutral-300`
/** 되돌리기 · 거절 · 펼치기 */
export const BTN_SECONDARY = `${BTN} max-sm:flex-1 border-2 border-neutral-900 bg-white font-extrabold text-neutral-900 hover:bg-neutral-100 disabled:border-neutral-300 disabled:text-neutral-500 disabled:hover:bg-white`
/** 보러 가기 링크 (공고 보기 등, 글자 뒤 16px 오른쪽 화살표) */
export const BTN_GO = `${BTN} border border-neutral-300 bg-white font-bold text-neutral-900 hover:border-neutral-900`
/** 약한 되돌리기 (내 지원 검토 중의 지원 철회): 테두리 없이 빨간 밑줄 글자. 같은 칸의 보러 가기(굵은 테두리)와 한눈에 갈리게 */
export const BTN_QUIET = `${BTN} max-sm:flex-1 bg-transparent font-bold text-red-700 underline underline-offset-4 hover:bg-red-50 active:bg-red-100 disabled:text-neutral-500 disabled:no-underline disabled:hover:bg-transparent`
export const BTN_CLASS = { primary: BTN_PRIMARY, secondary: BTN_SECONDARY, go: BTN_GO, quiet: BTN_QUIET }

/** 응답 기한 글자: 1시간 안(지난 것 포함) = red-700 900, 그 밖 = neutral-900 700 */
export const dueClass = (at, now) => {
  const t = toMs(at)
  return t != null && t - now < 3600000 ? 'font-black text-red-700' : 'font-bold text-neutral-900'
}
