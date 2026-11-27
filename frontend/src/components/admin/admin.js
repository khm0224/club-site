import { useCallback, useEffect, useRef, useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router-dom'
import { getAdminReports, getAdminSanctions } from '../../api/reportApi'
import { getAdminSettlements } from '../../api/settlementApi'
import { getAdminPayments } from '../../api/paymentApi'

/*
 * 관리자 화면(D-18) 포커스 되돌리기
 * 판 · 버튼으로 처리하고 다시 불러온 뒤, 누른 버튼이 사라져(보류 → 보류 버튼 없음 · 확정 → 지급 · 제재 취소 등) 포커스가 body 로 떨어졌으면
 * 그 줄 번호(rowAnchorId) → 그 줄도 없으면(필터에서 빠짐) 화면 제목으로 옮김. 버튼이 그대로면 판이 돌려준 자리 그대로
 */

/** 줄 번호(포커스 받는 곳, tabIndex -1) id */
export const rowAnchorId = (kind, id) => `admin-${kind}-${id}`

/**
 * const markFocus = useFocusAfterReload(data, kind, headingRef)
 * 처리 성공 직후 markFocus(id) → data 가 바뀌어 그려진 뒤 포커스가 body 면 rowAnchorId(kind, id) → 제목
 */
export function useFocusAfterReload(data, kind, headingRef) {
  const pending = useRef(null)
  useEffect(() => {
    const id = pending.current
    if (id == null) return
    pending.current = null
    const a = document.activeElement
    if (a && a !== document.body && a.isConnected) return
    ;(document.getElementById(rowAnchorId(kind, id)) ?? headingRef?.current)?.focus()
  }, [data, kind, headingRef])
  return (id) => { pending.current = id }
}

/*
 * 관리자 "처리할 일" 건수 (사이드바 배지 · 홈 · 탭 건수). 목록 API 를 size 1 로 불러 totalElements 만 씀 (API 변경 없음)
 * AdminLayout 이 한 번 불러 Outlet context 로 넘기고, 페이지는 처리한 뒤 refreshCounts() 로 다시 부름. 1분마다 · 탭으로 돌아오면 다시
 */

const total = (p) => p.then((res) => Number(res.data?.totalElements ?? 0)).catch(() => null)
const QUERIES = {
  received: () => getAdminReports({ status: 'RECEIVED', page: 1, size: 1 }),
  inReview: () => getAdminReports({ status: 'IN_REVIEW', page: 1, size: 1 }),
  appeal: () => getAdminSanctions({ appealPending: true, page: 1, size: 1 }),
  active: () => getAdminSanctions({ activeOnly: true, page: 1, size: 1 }),
  pending: () => getAdminSettlements({ status: 'PENDING', page: 1, size: 1 }),
  onHold: () => getAdminSettlements({ status: 'ON_HOLD', page: 1, size: 1 }),
  confirmed: () => getAdminSettlements({ status: 'CONFIRMED', page: 1, size: 1 }),
  // fee 브랜치: 입금 확인을 기다리는 수금 (선불 · 후불 · 착불)
  payWaiting: () => getAdminPayments({ status: 'WAITING', page: 1, size: 1 }),
}
const POLL_MS = 60000

export function useAdminCountsSource(dep) {
  const [counts, setCounts] = useState(null)
  const [at, setAt] = useState(null)
  const refreshCounts = useCallback(() => {
    const keys = Object.keys(QUERIES)
    Promise.all(keys.map((k) => total(QUERIES[k]()))).then((vals) => {
      setCounts(Object.fromEntries(keys.map((k, i) => [k, vals[i]])))
      setAt(Date.now())
    })
  }, [])
  useEffect(() => { Promise.resolve().then(refreshCounts) }, [dep, refreshCounts])
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) refreshCounts() }, POLL_MS)
    const onVisible = () => { if (!document.hidden) refreshCounts() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVisible) }
  }, [refreshCounts])
  return { counts, countsAt: at, refreshCounts }
}

/** 페이지에서: const { counts, refreshCounts } = useAdminCounts() */
export function useAdminCounts() {
  return useOutletContext() ?? { counts: null, countsAt: null, refreshCounts: () => {} }
}

/** 상태 칩 색 (점 + 글자). 색만으로 알리지 않게 이름은 늘 글자로 */
export const CHIP_TONE = {
  amber: { chip: 'bg-amber-50 text-amber-800 ring-amber-200', dot: 'bg-amber-500' },
  blue: { chip: 'bg-blue-50 text-blue-700 ring-blue-200', dot: 'bg-blue-600' },
  indigo: { chip: 'bg-indigo-50 text-indigo-700 ring-indigo-200', dot: 'bg-indigo-600' },
  green: { chip: 'bg-emerald-50 text-emerald-800 ring-emerald-200', dot: 'bg-emerald-600' },
  red: { chip: 'bg-red-50 text-red-700 ring-red-200', dot: 'bg-red-600' },
  rose: { chip: 'bg-rose-50 text-rose-700 ring-rose-200', dot: 'bg-rose-500' },
  gray: { chip: 'bg-gray-100 text-gray-700 ring-gray-200', dot: 'bg-gray-400' },
}

/** 얼마나 기다렸는지: "3일째" · "5시간째" · "방금" (ms 는 접수 시각) */
export function waited(ms, now = Date.now()) {
  const h = Math.floor((now - ms) / 3600000)
  if (h < 1) return { text: '방금', level: 0 }
  if (h < 24) return { text: `${h}시간째`, level: 0 }
  const d = Math.floor(h / 24)
  return { text: `${d}일째`, level: d >= 3 ? 2 : 1 }
}

/**
 * 탭을 주소(?tab=)에 둠 — 운영 현황에서 바로 그 탭으로 오고, 새로고침 · 뒤로 가기에도 같은 탭. 전체('')는 ?tab=all
 * const [tab, setTab] = useTabParam(['RECEIVED', ...], 'RECEIVED')
 */
export function useTabParam(values, fallback) {
  const [params, setParams] = useSearchParams()
  const raw = params.get('tab')
  const v = raw === 'all' ? '' : raw
  const tab = v != null && values.includes(v) ? v : fallback
  const setTab = useCallback((next) => {
    setParams((p) => { const n = new URLSearchParams(p); n.set('tab', next === '' ? 'all' : next); return n }, { replace: true })
  }, [setParams])
  return [tab, setTab]
}
