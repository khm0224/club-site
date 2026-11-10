import { useOutletContext } from 'react-router-dom'

/**
 * 레이아웃(CompanyLayout · DriverLayout)이 불러 둔 GET /api/users/me.
 * me: undefined = 불러오는 중, null = 불러오기 실패, 객체 = { verificationStatus, phoneVerified, ... }
 * reloadMe: 인증을 마친 뒤 호출 → 배너 · 잠금이 바로 풀림 (쿠키에 저장하지 않음 — 로드맵 7장 userSlice)
 */
export const useLayoutMe = () => useOutletContext() ?? { me: undefined, reloadMe: () => {} }

/**
 * 승인(기사 인증 · 회사 인증)은 그대로인데 이름 · 연락처를 바꿔서 본인인증만 풀린 계정.
 * 개인 화주는 본인인증 = 승인이라 풀리면 상태가 "인증 전"으로 바뀜 → 여기 해당 없음
 * me · 인증 정보(getMyVerification) 둘 다 verificationStatus · phoneVerified 를 가짐
 */
export const needsReverify = (me) => !!me && me.verificationStatus === 'APPROVED' && !me.phoneVerified
