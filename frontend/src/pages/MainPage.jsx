import { Link } from 'react-router-dom'
import PublicHeader from '../components/layout/PublicHeader'
import { Logo } from '../components/common/ui'

// E안 메인 — 화주/기사 두 갈래 진입 + 이용 흐름 소개
const STEPS = [
  { n: '01', t: '요청 등록', d: '상차지 · 하차지, 화물 정보를 입력하면 예상 요금이 바로 계산됩니다.' },
  { n: '02', t: '기사 수락', d: '조건에 맞는 차량을 가진 기사님이 요청을 보고 직접 수락합니다.' },
  { n: '03', t: '출발 · 상차', d: '기사님이 단계를 누를 때마다 화주 화면의 진행 상태가 바뀝니다.' },
  { n: '04', t: '하차 완료', d: '도착하면 하차 완료 처리. 내역과 요금이 한곳에 남습니다.' },
]

export default function MainPage() {
  return (
    <div className="min-h-screen bg-white">
      <PublicHeader />

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(60rem_30rem_at_80%_-10%,#E0E7FF,transparent)]" />
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:py-24">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200">
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-600" /> 화주와 기사를 바로 잇는 화물 운송
            </span>
            <h1 className="mt-5 text-4xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-5xl">
              짐은 등록만,<br /><span className="text-indigo-700">배차는 기사님이</span> 직접.
            </h1>
            <p className="mt-5 max-w-lg text-lg text-slate-600">
              전화 돌릴 필요 없이 운송 요청을 올리고, 수락부터 하차까지 진행 상황을 한 화면에서 확인하세요.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/signup?role=COMPANY" className="rounded-xl bg-indigo-700 px-6 py-3.5 font-semibold text-white shadow-lg shadow-indigo-700/20 hover:bg-indigo-800">화주로 시작하기</Link>
              <Link to="/signup?role=DRIVER" className="rounded-xl bg-white px-6 py-3.5 font-semibold text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50">기사로 시작하기</Link>
            </div>
          </div>

          {/* 진행 카드 미리보기 */}
          <div className="relative">
            <div className="rounded-3xl bg-white p-6 shadow-2xl shadow-indigo-900/10 ring-1 ring-slate-200">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-500">요청 #1024</p>
                <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-700 ring-1 ring-sky-200">운송 중</span>
              </div>
              <div className="mt-4 space-y-2 text-sm">
                <p className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-indigo-600" />서울 성동구 성수이로 88</p>
                <p className="flex items-center gap-2"><span className="h-2 w-2 rounded-full border-2 border-indigo-600" />경기 평택시 포승읍 평택항로 25</p>
              </div>
              <div className="mt-6 grid grid-cols-4 gap-2 text-center text-xs font-semibold">
                {['수락', '출발', '상차', '하차'].map((s, i) => (
                  <div key={s}>
                    <div className={`mx-auto mb-1.5 h-2 rounded-full ${i < 3 ? 'bg-indigo-600' : 'bg-slate-200'}`} />
                    <span className={i < 3 ? 'text-indigo-700' : 'text-slate-400'}>{s}</span>
                  </div>
                ))}
              </div>
              <div className="mt-6 flex items-center justify-between rounded-2xl bg-slate-50 p-4">
                <div>
                  <p className="text-xs text-slate-500">배차 기사</p>
                  <p className="font-semibold">김기사 · 34나5678 윙바디 2.5t</p>
                </div>
                <p className="text-lg font-extrabold text-indigo-700">168,000원</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 두 갈래 */}
      <section className="mx-auto grid max-w-6xl gap-5 px-4 sm:px-6 md:grid-cols-2">
        <div className="rounded-3xl bg-indigo-700 p-8 text-white">
          <p className="text-sm font-semibold text-indigo-200">화주 · 회사</p>
          <h3 className="mt-2 text-2xl font-bold">요청 올리고, 진행만 확인</h3>
          <ul className="mt-5 space-y-2 text-indigo-100">
            <li>· 거리 · 톤수 · 차종으로 예상 요금 자동 계산</li>
            <li>· 배차 대기 / 운송 중 / 완료 현황 대시보드</li>
            <li>· 배차 전이면 언제든 요청 취소</li>
          </ul>
          <Link to="/signup?role=COMPANY" className="mt-7 inline-block rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-indigo-700">회사로 회원가입</Link>
        </div>
        <div className="rounded-3xl bg-slate-900 p-8 text-white">
          <p className="text-sm font-semibold text-slate-400">기사</p>
          <h3 className="mt-2 text-2xl font-bold">내 차에 맞는 요청만 골라 수락</h3>
          <ul className="mt-5 space-y-2 text-slate-300">
            <li>· 차종 · 톤수가 맞는지 수락 전에 바로 확인</li>
            <li>· 출발 → 상차 → 하차 버튼 한 번으로 진행 처리</li>
            <li>· 운행 가능 상태를 켜고 끌 수 있어요</li>
          </ul>
          <Link to="/signup?role=DRIVER" className="mt-7 inline-block rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-slate-900">기사로 회원가입</Link>
        </div>
      </section>

      {/* 이용 흐름 */}
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <h2 className="text-center text-3xl font-bold text-slate-900">이렇게 진행돼요</h2>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s) => (
            <div key={s.n} className="rounded-2xl bg-page p-6">
              <p className="text-sm font-extrabold text-indigo-700">{s.n}</p>
              <p className="mt-2 text-lg font-bold">{s.t}</p>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{s.d}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-page">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-3 px-4 py-8 text-sm text-slate-500 sm:flex-row sm:items-center sm:px-6">
          <Logo />
          <p>© 2026 화물잇다 · 부트캠프 팀 프로젝트</p>
        </div>
      </footer>
    </div>
  )
}
