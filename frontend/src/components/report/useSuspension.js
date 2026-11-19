import { useEffect, useState } from 'react'
import { getMySanctions } from '../../api/reportApi'

/*
 * 지금 효력이 있는 일시 정지 (끝나는 시각이 가장 늦은 것). 없거나 불러오기 실패면 null
 * 화면 틀(화주 · 기사)이 한 번 불러와 맨 위 안내 띠에 씀. 못 불러와도 화면은 막지 않음 (안내만 빠짐)
 */
export function useSuspension() {
  const [suspension, setSuspension] = useState(null)
  useEffect(() => {
    let alive = true
    getMySanctions()
      .then((res) => {
        const list = (res.data ?? []).filter((s) => s.sanctionType === 'SUSPENSION' && s.active && !s.revoked)
        list.sort((a, b) => String(b.endsAt).localeCompare(String(a.endsAt)))
        if (alive) setSuspension(list[0] ?? null)
      })
      .catch(() => { if (alive) setSuspension(null) })
    return () => { alive = false }
  }, [])
  return suspension
}
