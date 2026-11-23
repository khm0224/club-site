import { BTN } from '../../pages/main/shared'
import { FOCUS } from '../common/ui'

/*
 * 로그인 · 회원가입 · 비밀번호 찾기 · 404 의 겉모양 = 메인 공개 화면 모양 그대로 (새 디자인 말 없음)
 * 버튼은 메인 BTN(rounded-xl · 600 · 색 전환) 에 메인과 같은 색 · 크기, 제목은 메인 h2 와 같은 굵기 · 자간, 글은 slate 600
 * 누르는 곳 44px 이상 · 주 버튼 56px(메인 CTA h-14) · 글자 14px 이상
 */
export const AUTH_H1 = 'text-[32px] font-bold leading-[1.25] tracking-[-0.02em] text-slate-900'
export const AUTH_KICKER = 'text-lg font-semibold text-indigo-700'
export const AUTH_LEAD = 'mt-3 text-[17px] leading-relaxed text-slate-600'
export const AUTH_H2 = 'text-lg font-bold text-slate-900'
/** 주 버튼 (메인 "요금 확인" · "이 조건으로 요청하기" 와 같은 모양) */
export const BTN_PRIMARY = `${BTN} h-14 w-full bg-indigo-700 px-7 text-lg text-white hover:bg-indigo-800 active:bg-indigo-900 aria-busy:cursor-progress`
/** 보조 버튼 (흰 바탕 · 회색 테두리) */
export const BTN_OUTLINE = `${BTN} h-12 border border-slate-300 bg-white px-5 text-[16px] text-slate-900 hover:bg-slate-50 active:bg-slate-100 aria-busy:cursor-progress`
/** 문장 안 · 아래 링크 (밑줄) */
export const TEXT_LINK = `inline-flex min-h-11 min-w-11 items-center justify-center rounded font-semibold text-indigo-700 underline underline-offset-4 hover:text-indigo-900 ${FOCUS}`
/** 글자 버튼 · 링크 (밑줄 없음, 회색) */
export const TEXT_BTN = `inline-flex min-h-11 items-center rounded px-1 font-semibold text-slate-700 hover:text-slate-900 ${FOCUS}`
/** 오류 칸(aria-invalid → 바탕 rose-50) 안 placeholder 를 slate-600 으로 (slate-500 은 rose-50 위에서 4.5:1 아래) */
export const INVALID_PH = '[&_[aria-invalid=true]]:placeholder:text-slate-600'
