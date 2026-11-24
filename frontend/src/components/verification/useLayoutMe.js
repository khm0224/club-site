import { useOutletContext } from 'react-router-dom'

/**
 * 레이아웃(CompanyLayout · DriverLayout)이 불러 둔 GET /api/users/me.
 * me: undefined = 불러오는 중, null = 불러오기 실패, 객체 = { verificationStatus, phoneVerified, ... }
 * reloadMe: 인증을 마친 뒤 호출 → 배너 · 잠금이 바로 풀림 (쿠키에 저장하지 않음 — 로드맵 7장 userSlice)
 * refreshCounts: 화주 틀(CompanyLayout) 사이드바 상태 건수를 다시 불러옴 (취소 · 선정 · 직접 배차 · 배차 취소 · 완료 확인 뒤).
 *   기사 틀에는 없음 → 없으면 아무것도 안 함
 * applyCounts(summary): 이미 받은 getSummary 응답으로 사이드바 건수를 바로 바꿈 (대시보드가 씀, 같은 요청을 두 번 보내지 않게)
 */
const noop = () => {}
export const useLayoutMe = () => {
  const ctx = useOutletContext() ?? { me: undefined, reloadMe: noop }
  return { refreshCounts: noop, applyCounts: noop, ...ctx }
}

/**
 * 승인(기사 인증 · 회사 인증)은 그대로인데 이름 · 연락처를 바꿔서 본인인증만 풀린 계정.
 * 개인 화주는 본인인증 = 승인이라 풀리면 상태가 "인증 전"으로 바뀜 → 여기 해당 없음
 * me · 인증 정보(getMyVerification) 둘 다 verificationStatus · phoneVerified 를 가짐
 */
export const needsReverify = (me) => !!me && me.verificationStatus === 'APPROVED' && !me.phoneVerified
