import PublicHeader from '../components/layout/PublicHeader'
// 이용 방법(#how): 로고 → 기사님 휴대폰 → 화주 노트북으로 이어지는 스크롤 이야기 (왼쪽 섹션 내비가 처음부터 지켜봐야 해서 바로 불러옴)
import HowStory from '../components/landing/HowStory'
import { useSmoothScroll } from './main/smoothScroll'
import { useQuickAnchorJump, useSectionSnap } from './main/mainScroll'
import SideNav from './main/SideNav'
import Hero from './main/Hero'
import WhySection from './main/WhySection'
import FeeSection from './main/FeeSection'
import VehicleSection from './main/VehicleSection'
import DriverSection from './main/DriverSection'
import ClosingWaybill from './main/ClosingWaybill'
import SiteFooter from './main/SiteFooter'

/*
 * 메인 (design.md 4.1)
 * 주 사용자: 사무실 PC로 들어오는 화주 담당자 → "얼마야? → 믿을 만해? → 어떻게 진행돼?" 순서로 답한다.
 * 보조 사용자: 휴대폰으로 들어오는 기사 → 아래쪽 기사 섹션에서 큰 글씨로.
 */

const NAV = [
  { href: '#how', label: '이용 방법' },
  { href: '#fee', label: '요금 안내' },
  { href: '#vehicle', label: '차량 안내' },
  { href: '#driver', label: '기사님' },
]

export default function MainPage() {
  useSmoothScroll()
  useQuickAnchorJump()
  useSectionSnap()
  return (
    <div className="main-v2 min-h-screen bg-white text-slate-900">
      <PublicHeader links={NAV} />
      <SideNav />

      {/* ① 첫 화면: 문구 · 요금 검색 · 그림 */}
      <Hero />

      {/* ② 왜 화물잇다: 지금까지 vs 화물잇다에서 (강점 네 가지 → 아래 챕터로) */}
      <WhySection />

      {/* ③ 이용 방법: 로고 장면(스크롤 + 자동 재생) → 기사님 휴대폰 → 화주 노트북 → 단계별 화면 */}
      <HowStory />

      {/* ④ 요금 안내 */}
      <FeeSection />

      {/* ⑤ 차량 안내 */}
      <VehicleSection />

      {/* ⑥ 기사님: 왼쪽 장점 줄이 오른쪽 휴대폰 데모 장면에 맞춰 밝아짐 */}
      <DriverSection />

      {/* ⑦ 마무리: 운송장 (#start) */}
      <ClosingWaybill />

      <SiteFooter />
    </div>
  )
}
