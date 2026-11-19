import { useCallback, useEffect, useRef, useState } from 'react'
import { arriveVisit, completeVisit, getVisits } from '../../../api/assignmentApi'
import { errorMessage } from '../../../api/axios'
import { isRunning } from './trip'

/*
 * 운행 중 카드들의 지점(VisitItem[])을 페이지에서 한꺼번에 들고 있음 (오늘 요약 "다음 일정"이 지금 지점 값을 써서)
 * 불러오기 · 도착 · 완료 로직은 components/driver/VisitPanel.jsx 의 load · doArrive · doComplete 를 옮겨 온 것
 *   (VisitPanel 은 그대로 둠). 두 번 누름 막기 · 처리 중 표시 · 오류 문구 자리는 부르는 쪽(OngoingPage)이 맡음
 * - 운행 중(DEPARTED · PICKED_UP) 카드가 처음 보이거나 배차 상태가 바뀌면 그 카드 지점을 불러옴 (VisitPanel 이 붙을 때 불러오던 것과 같음)
 * - 카드마다 요청 번호: 늦게 온 옛 응답이 새 값을 덮지 않게
 * arrive · complete: 성공하면 null, 실패하면 문구
 */
// 카드별 요청 번호 하나 올림
const bump = (ref, id) => {
  ref.current[id] = (ref.current[id] ?? 0) + 1
  return ref.current[id]
}

export default function useVisits(list) {
  const [map, setMap] = useState({}) // id → { visits, error, loading }
  const seqRef = useRef({})
  const keyRef = useRef({}) // id → 마지막으로 불러온 배차 상태
  const aliveRef = useRef(true)

  useEffect(() => {
    aliveRef.current = true
    return () => { aliveRef.current = false }
  }, [])

  const put = useCallback((id, s, patch) => {
    if (!aliveRef.current || seqRef.current[id] !== s) return
    setMap((m) => ({ ...m, [id]: { ...m[id], ...patch } }))
  }, [])

  // VisitPanel load
  const load = useCallback(async (id) => {
    const s = bump(seqRef, id)
    setMap((m) => ({ ...m, [id]: { ...m[id], loading: true } }))
    try {
      const res = await getVisits(id)
      put(id, s, { visits: Array.isArray(res.data) ? res.data : [], error: '', loading: false })
      return true
    } catch (err) {
      put(id, s, { error: errorMessage(err), loading: false })
      return false
    }
  }, [put])

  useEffect(() => {
    if (!list) return
    const seen = new Set()
    list.filter(isRunning).forEach((d) => {
      const id = d.shipmentAssignmentId
      seen.add(String(id))
      if (keyRef.current[id] === d.assignmentStatus) return
      keyRef.current[id] = d.assignmentStatus
      Promise.resolve().then(() => load(id))
    })
    Object.keys(keyRef.current).forEach((id) => { if (!seen.has(id)) delete keyRef.current[id] })
  }, [list, load])

  // VisitPanel doArrive: 성공하면 받은 지점 목록 그대로, 실패하면 다시 불러옴
  const arrive = useCallback(async (id, v) => {
    const s = bump(seqRef, id)
    try {
      const res = await arriveVisit(id, v.executionId)
      if (Array.isArray(res.data)) put(id, s, { visits: res.data, error: '' })
      else await load(id)
      return null
    } catch (err) {
      const msg = errorMessage(err)
      await load(id)
      return msg
    }
  }, [load, put])

  // VisitPanel doComplete: 완료 뒤 지점을 다시 불러옴 (배차 목록은 부르는 쪽이 다시 불러옴)
  const complete = useCallback(async (id, v, body) => {
    try {
      await completeVisit(id, v.executionId, body)
    } catch (err) {
      return errorMessage(err)
    }
    await load(id)
    return null
  }, [load])

  return { map, load, arrive, complete }
}
