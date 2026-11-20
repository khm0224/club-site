import { FOCUS } from '../../../components/common/ui'

/*
 * 요청 상세 주 버튼 (배차 콘솔 모양: 모서리 없음 · 900 굵기)
 * main: 64px 검정 "이 요청에 지원하기" (휴대폰 아래 바 56px) / line: 56px 흰 바탕 검은 테두리 (지원 철회 · 보러 가기)
 * 누를 수 없음(disabled) = neutral-200 바탕 · neutral-600 글자 (design.md 8.2 #4: 글자는 그대로, 이유는 버튼 밖 한 줄)
 * busy: ui.jsx Button 과 같은 규칙 — 색 · 포커스는 그대로(disabled 아님), 클릭만 막고 aria-busy · aria-disabled
 */
const BASE = `grid w-full place-items-center rounded-none px-3 text-center font-black transition-colors motion-reduce:transition-none disabled:cursor-not-allowed aria-busy:cursor-progress ${FOCUS}`
export const CTA = {
  main: `${BASE} h-16 bg-neutral-900 text-[24px] leading-8 text-white hover:bg-neutral-700 active:bg-neutral-800 disabled:border-2 disabled:border-neutral-300 disabled:bg-neutral-200 disabled:text-neutral-600 disabled:hover:bg-neutral-200`,
  bar: `${BASE} h-14 bg-neutral-900 text-[20px] leading-7 text-white hover:bg-neutral-700 active:bg-neutral-800 disabled:border-2 disabled:border-neutral-300 disabled:bg-neutral-200 disabled:text-neutral-600 disabled:hover:bg-neutral-200`,
  // 운행이 꺼져 있을 때 [운행 켜고 지원하기]: 요청 찾기 미리보기 CTA_DRIVE 와 같은 초록 (main 64px · bar 56px)
  drive: `${BASE} h-16 bg-emerald-700 text-[24px] leading-8 text-white hover:bg-emerald-800 active:bg-emerald-900`,
  driveBar: `${BASE} h-14 bg-emerald-700 text-[20px] leading-7 text-white hover:bg-emerald-800 active:bg-emerald-900`,
  line: `${BASE} h-14 border-2 border-neutral-900 bg-white text-[20px] leading-7 text-neutral-900 hover:bg-neutral-100`,
}
