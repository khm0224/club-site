import { Link } from 'react-router-dom'
import { Logo, FOCUS } from '../../components/common/ui'
import { WRAP } from './shared'

// 메인 페이지 구간 (MainPage.jsx 에서 나눔)
/* ───────────── 푸터 ─────────────
 * 실제 서비스 푸터 구성(로고·소개 / 메뉴 열 / 아래 줄 저작권·고지)을 따르되,
 * 없는 회사 정보(대표, 사업자번호, 주소, 고객센터 번호)와 없는 페이지(약관 등)는 만들지 않는다. */
const FOOTER_COLS = [
  { t: '서비스', links: [['이용 방법', '#how'], ['진행 상황', '#progress'], ['요금 안내', '#fee'], ['차량 안내', '#vehicle']] },
  { t: '화주', links: [['가입하기', '/signup?role=COMPANY'], ['운송 요청', '/company/requests/new']] },
  { t: '기사님', links: [['가입하기', '/signup?role=DRIVER'], ['요청 찾기', '/driver/open']] },
]

export default function SiteFooter() {
  const linkCls = `inline-flex min-h-10 items-center rounded text-[14px] text-slate-600 transition-colors hover:text-slate-900 motion-reduce:transition-none ${FOCUS}`
  return (
    <footer className="border-t border-slate-200 bg-page">
      {/* 한 줄: 로고 · 한 줄 소개 | 메뉴 (묶음마다 이름 + 가로 링크) */}
      <div className={`${WRAP} flex flex-col gap-4 py-6 lg:flex-row lg:items-center lg:justify-between lg:gap-10`}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <Logo />
          <p className="text-[14px] text-slate-600">화주와 화물차 기사님을 바로 잇는 운송 서비스</p>
        </div>
        <div className="flex flex-wrap gap-x-8 gap-y-1">
          {FOOTER_COLS.map((c) => (
            <nav key={c.t} aria-label={`푸터 ${c.t} 메뉴`} className="flex flex-wrap items-center gap-x-3">
              <p className="text-[14px] font-semibold text-slate-900">{c.t}</p>
              <ul className="flex flex-wrap items-center gap-x-3">
                {c.links.map(([label, to]) => (
                  <li key={label}>
                    {to.startsWith('#') ? <a href={to} className={linkCls}>{label}</a> : <Link to={to} className={linkCls}>{label}</Link>}
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </div>

      {/* 아래: 저작권 · 고지 한 줄 */}
      <div className="border-t border-slate-200">
        <div className={`${WRAP} flex flex-col gap-1 py-3 text-[14px] leading-relaxed text-pretty text-slate-600 xl:flex-row xl:justify-between xl:gap-10`}>
          <p><span className="font-semibold text-slate-700">© 2026 화물잇다</span> · 한림대학교 KDT Java 풀스택 부트캠프 팀 프로젝트 · 실제 운송 서비스가 아닌 포트폴리오 사이트</p>
          <p className="xl:shrink-0 xl:text-right">금액 · 번호 · 이름은 예시 · 영상 Pexels · 그림 일부 Fluent Emoji (MIT)</p>
        </div>
      </div>
    </footer>
  )
}

/* ───────────── 작은 조각 ───────────── */
