import { useCallback, useEffect, useState } from 'react'
import { getRequestVisits } from '../../../api/requestApi'
import { errorMessage } from '../../../api/axios'

/**
 * P4-5 지점 진행 (도착 · 완료 시각 · 인수자 · 실제 상하차 양) — 예전 TripProgressCard 의 불러오기 그대로
 * 상세를 받은 뒤 처음 + 요청 상태가 바뀔 때 다시. 실패하면 error 문구 (지점은 요청 내용으로 그대로 보임)
 * 요청 상세가 한 번 불러 경로 판(지점 줄)과 지금 판(왕복의 하차 · 복귀 단계)에 같이 넘김
 */
export function useRequestVisits(shipmentId, status) {
  const [visits, setVisits] = useState(null)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    try {
      const res = await getRequestVisits(shipmentId)
      setVisits(Array.isArray(res.data) ? res.data : [])
      setError('')
    } catch (err) {
      setError(errorMessage(err))
    }
  }, [shipmentId])
  // 상세를 받기 전(status 없음)에는 부르지 않음 — 예전 TripProgressCard 도 상세가 그려진 뒤에 붙었음
  useEffect(() => {
    if (status == null) return
    Promise.resolve().then(load)
  }, [load, status])
  return { visits, error }
}
