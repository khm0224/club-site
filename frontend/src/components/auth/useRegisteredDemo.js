import { useEffect, useState } from 'react'
import { checkEmail } from '../../api/authApi'
import { lookupEmails, readSignups, registeredAccounts } from './demoRegistry'

/*
 * 로그인 화면의 시연용 판에 더할 "새로 가입한 계정" 목록. enabled(개발 서버)일 때만 서버에 물어봄.
 * 서버가 꺼져 있거나 일부 확인이 실패하면 그 계정만 빠짐 (화면은 막지 않음)
 */
export function useRegisteredDemo(enabled) {
  const [list, setList] = useState([])
  useEffect(() => {
    if (!enabled) return undefined
    let alive = true
    const saved = readSignups()
    Promise.allSettled(lookupEmails(saved).map(async (email) => ((await checkEmail(email)).data.exists ? email : null)))
      .then((results) => {
        if (!alive) return
        const exists = new Set(results.filter((r) => r.status === 'fulfilled' && r.value).map((r) => r.value))
        setList(registeredAccounts(saved, exists))
      })
    return () => { alive = false }
  }, [enabled])
  return list
}
