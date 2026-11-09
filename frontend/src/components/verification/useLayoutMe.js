import { useOutletContext } from 'react-router-dom'

/**
 * 레이아웃(CompanyLayout · DriverLayout)이 불러 둔 GET /api/users/me.
 * me: undefined = 불러오는 중, null = 불러오기 실패, 객체 = { verificationStatus, phoneVerified, ... }
 * reloadMe: 인증을 마친 뒤 호출 → 배너 · 잠금이 바로 풀림 (쿠키에 저장하지 않음 — 로드맵 7장 userSlice)
 */
export const useLayoutMe = () => useOutletContext() ?? { me: undefined, reloadMe: () => {} }
