import { EASE_COLOR } from '../office'

// 운송 요청 등록(화주 사무용) 칸 모양 · 오류 연결 도우미
export const SELECT_BASE = `h-11 rounded-lg border border-slate-500 bg-white text-[14px] text-gray-900 aria-invalid:bg-rose-50 focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-600 ${EASE_COLOR}`
export const SELECT = `${SELECT_BASE} px-3.5`
// 칸 설명(A): 15px · gray-700. 두 줄 안내의 둘째 줄만 14px · gray-600 (가장 작은 글자)
export const NOTE = 'text-[15px] leading-6 text-gray-700'
export const NOTE_SUB = 'text-[14px] leading-5 text-gray-600'

/** Field 에 넘길 { error, invalid }. errors: Map(data-field 키 → 문구), 문구 '' 이면 표시만 */
export const fieldError = (errors, key) => {
  const message = errors?.get(key)
  return message === undefined ? {} : { error: message || undefined, invalid: true }
}
