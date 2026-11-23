import { useLocation } from 'react-router-dom'
import FilterBar from './FilterBar'

/*
 * 내 운송 링크 줄 (D-04 E안): 아래 탭 "내 운송" 이 묶는 세 화면 맨 위 [내 지원 | 정기 제안 | 지난 운송]
 * 휴대폰 · 태블릿(lg 미만)만 — PC 는 사이드바가 같은 역할. 주소는 그대로, 지금 화면 = 검정 칸 (aria-current="page")
 */
const LINKS = [
  { value: '/driver/applications', label: '내 지원' },
  { value: '/driver/offers', label: '정기 제안' },
  { value: '/driver/history', label: '지난 운송' },
]

export default function MyTripsNav() {
  const { pathname } = useLocation()
  return <FilterBar kind="link" label="내 운송" options={LINKS} value={pathname} className="mb-4 lg:hidden" />
}
