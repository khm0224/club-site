import { Alert, Pagination } from '../common/ui'
import { CARD, officeBtn } from '../company/office'
import { num } from '../../utils/format'
import { CHIP_TONE } from './admin'

/*
 * 관리자 화면(D-18) 작은 부품 — 화주 사무용 겉모양(office.js · OfficeParts)을 그대로 씀
 * - ListCard: 목록 판 (판 하나 · 줄은 gray-100 선 · 표 머리는 넓을 때만). 판 안에 판을 두지 않음
 * - ListFoot: 요청 목록과 같은 쪽 줄 — 왼쪽 "48건 중 1~20", 가운데 공통 Pagination (응답의 totalElements 만 씀, 따로 부르지 않음)
 * - LoadError: 불러오기 실패 한 줄(role=alert, 늘 그려 둠) + [다시 불러오기] (데이터가 없을 때만)
 * - 포커스 되돌리기(useFocusAfterReload)는 admin.js
 */
export const LIST_HEAD = 'hidden items-center border-b border-gray-200 bg-gray-50 px-4 py-2.5 text-[14px] font-semibold leading-5 text-gray-600 @min-[720px]:grid'

export function ListCard({ label, children }) {
  return <section aria-label={label} className={`${CARD} @container overflow-hidden`}>{children}</section>
}

export function ListFoot({ data, size = 20, onChange }) {
  if (!data || !data.totalElements) return null
  const start = (data.page - 1) * size + 1
  const end = Math.min(data.page * size, data.totalElements)
  return (
    <div className="mt-3 grid grid-cols-1 items-center justify-items-center gap-2 sm:grid-cols-[1fr_auto_1fr] sm:justify-items-stretch sm:gap-3">
      <p className="text-[14px] leading-5 tabular-nums text-gray-600">{num(data.totalElements)}건 중 {num(start)}~{num(end)}</p>
      <div className="[&>nav]:mt-0">
        <Pagination page={data.page} totalPages={data.totalPages} onChange={onChange} />
      </div>
      <span aria-hidden="true" className="hidden sm:block" />
    </div>
  )
}

export function LoadError({ error, showRetry, onRetry }) {
  return (
    <>
      <Alert live className="mb-3">{error}</Alert>
      {error && showRetry && <button type="button" onClick={onRetry} className={`${officeBtn('outline')} mb-4`}>다시 불러오기</button>}
    </>
  )
}

/** 색 상태 칩 (점 + 글자, 26px). tone = admin.js CHIP_TONE 의 키 */
export function ToneChip({ tone = 'gray', children }) {
  const t = CHIP_TONE[tone] ?? CHIP_TONE.gray
  return (
    <span className={`inline-flex h-[26px] w-fit shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-[14px] font-semibold leading-5 ring-1 ring-inset ${t.chip}`}>
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${t.dot}`} />{children}
    </span>
  )
}

/** 기다린 시간 칩: 하루 안 회색 · 1~2일 주황 · 3일 넘으면 빨강 (글자로도 "n일째") */
export function WaitChip({ w }) {
  const cls = ['bg-gray-100 text-gray-700', 'bg-amber-50 text-amber-800', 'bg-red-50 text-red-700'][w.level]
  return <span className={`inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-md px-1.5 text-[14px] font-semibold tabular-nums leading-5 ${cls}`}>{w.text}</span>
}
