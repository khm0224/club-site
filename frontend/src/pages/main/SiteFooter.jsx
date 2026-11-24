import { Link } from 'react-router-dom'
import { Logo, FOCUS } from '../../components/common/ui'
import { WRAP } from './shared'

// 메인 페이지 구간 (MainPage.jsx 에서 나눔)
/* ───────────── 푸터 ─────────────
 * 실제 서비스 푸터 구성(로고·소개 / 메뉴 열 / 아래 줄 저작권·고지)을 따르되,
 * 없는 회사 정보(대표, 사업자번호, 주소, 고객센터 번호)와 없는 페이지(약관 등)는 만들지 않는다. */
const FOOTER_COLS = [
  { t: '서비스', links: [['이용 방법', '#how'], ['진행 상황', '#progress'], ['요금 안내', '#fee'], ['차량 안내', '#vehicle']] },
  { t: '화주', links: [['화주로 가입하기', '/signup?role=COMPANY'], ['운송 요청하기', '/company/requests/new'], ['로그인', '/login']] },
  { t: '기사님', links: [['기사로 가입하기', '/signup?role=DRIVER'], ['요청 찾기', '/driver/open'], ['로그인', '/login']] },
]

export default function SiteFooter() {
  const linkCls = `inline-flex min-h-8 items-center rounded text-[14px] text-slate-600 transition-colors hover:text-slate-900 motion-reduce:transition-none ${FOCUS}`
  return (
    <footer className="border-t border-slate-200 bg-page">
      {/* 위: 로고 · 소개 | 메뉴 3열 (요금표는 요금 안내 섹션에 있어 푸터에는 두지 않음) */}
      <div className={`${WRAP} grid gap-8 py-8 md:grid-cols-[minmax(0,1fr)_auto] md:gap-16 lg:py-10`}>
        <div>
          <Logo />
          <p className="mt-3 max-w-xs text-[14px] leading-relaxed text-slate-600">
            화주와 화물차 기사님을 바로 잇는 운송 서비스. 요금은 공식대로, 진행 상황은 화면에서 바로.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-x-10 gap-y-6 sm:gap-x-14">
          {FOOTER_COLS.map((c) => (
            <nav key={c.t} aria-label={`푸터 ${c.t} 메뉴`}>
              <p className="text-[14px] font-semibold text-slate-900">{c.t}</p>
              <ul className="mt-2">
                {c.links.map(([label, to]) => (
                  <li key={label}>
                    {to.startsWith('#') ? (
                      <a href={to} className={linkCls}>{label}</a>
                    ) : (
                      <Link to={to} className={linkCls}>{label}</Link>
                    )}
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </div>

      {/* 아래: 저작권 · 고지 (두 줄 이내) */}
      <div className="border-t border-slate-200">
        <div className={`${WRAP} flex flex-col gap-1 py-4 text-[14px] leading-relaxed text-pretty text-slate-600 xl:flex-row xl:justify-between xl:gap-10`}>
          <p><span className="font-semibold text-slate-700">© 2026 화물잇다</span> · 한림대학교 KDT Java 풀스택 부트캠프 팀 프로젝트 · 실제 운송 서비스가 아닌 포트폴리오 사이트</p>
          <p className="xl:shrink-0 xl:text-right">금액 · 번호 · 이름은 예시 · 영상 Pexels · 그림 일부 Fluent Emoji (MIT)</p>
        </div>
      </div>
    </footer>
  )
}

/* ───────────── 작은 조각 ───────────── */
