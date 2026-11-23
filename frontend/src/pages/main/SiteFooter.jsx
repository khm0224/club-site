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
  const linkCls = `rounded text-[15px] text-slate-600 transition-colors hover:text-slate-900 motion-reduce:transition-none ${FOCUS}`
  return (
    <footer className="border-t border-slate-200 bg-page">
      <div className={`${WRAP} grid gap-12 py-14 lg:grid-cols-[minmax(0,1.2fr)_repeat(3,minmax(0,0.6fr))_minmax(0,1fr)] lg:gap-10 lg:py-16`}>
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-[15px] leading-relaxed text-slate-600">
            화주와 화물차 기사님을 바로 잇는 운송 서비스. 요금은 공식대로, 진행 상황은 화면에서 바로.
          </p>
        </div>

        {FOOTER_COLS.map((c) => (
          <nav key={c.t} aria-label={`푸터 ${c.t} 메뉴`}>
            <p className="text-[14px] font-semibold text-slate-900">{c.t}</p>
            <ul className="mt-4 space-y-3">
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

        {/* 요금 기준 요약: 운송장 칸처럼 */}
        <div>
          <p className="text-[14px] font-semibold text-slate-900">요금 기준</p>
          <dl className="mt-4 border-t border-slate-300 text-[14px]">
            {[
              ['기본', '50,000원'],
              ['거리 1km당', '1,500원'],
              ['톤수 1톤당', '20,000원'],
              ['차종·화물 추가', '+10,000원부터'],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 border-b border-slate-200 py-2">
                <dt className="text-slate-600">{k}</dt>
                <dd className="font-semibold tabular-nums text-slate-900">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-[14px] text-slate-600">100원 단위 올림 · 경유 · 긴급 · 왕복은 요금 안내에</p>
        </div>
      </div>

      <div className="border-t border-slate-200">
        <div className={`${WRAP} flex flex-col gap-3 py-6 text-[14px] leading-relaxed text-pretty text-slate-600 lg:flex-row lg:items-start lg:justify-between lg:gap-10`}>
          <div>
            <p className="font-semibold text-slate-700">© 2026 화물잇다</p>
            <p className="mt-1">한림대학교 KDT Java 풀스택 부트캠프 팀 프로젝트. 실제 운송 서비스를 제공하지 않는 포트폴리오용 사이트예요.</p>
          </div>
          <div className="lg:text-right">
            <p>화면 속 금액은 요금 공식으로 계산한 예시이고, 운송장 번호·기사 이름은 예시예요.</p>
            <p className="mt-1">영상: Pexels 무료 라이선스 · 일부 그림: Microsoft Fluent Emoji (MIT)</p>
          </div>
        </div>
      </div>
    </footer>
  )
}

/* ───────────── 작은 조각 ───────────── */
