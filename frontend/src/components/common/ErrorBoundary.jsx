import { Component } from 'react'

/*
 * 화면을 그리다 에러가 나면 앱 전체가 하얘지는 대신 이 안내를 보여 줌
 * 그림: 고속도로 휴게소에 잠깐 들른 화물차 (김 나는 커피). 뜻은 분명하게 "문제가 생겼어요 → 다시 시도"
 * - [다시 시도]: 이 영역만 다시 그림 / [처음 화면으로]: 홈으로 새로 불러옴
 * - 레이아웃은 그대로 두고 본문만 감쌈 (CompanyLayout · DriverLayout), 화면을 옮기면 자동으로 다시 그림(key)
 * - 개발 서버에서만 에러 내용을 작게 보여 줌
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('화면 오류', error, info?.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    const home = this.props.home ?? '/'
    return (
      <div role="alert" className="mx-auto flex max-w-[560px] flex-col items-center px-4 py-10 text-center sm:py-14">
        <RestStop />
        <p className="mt-6 text-[14px] font-semibold tracking-wide text-amber-700">잠깐 휴게소에 들렀어요</p>
        <h1 className="mt-1.5 text-[24px] font-bold tracking-[-0.02em] text-slate-900 sm:text-[26px]">화면을 불러오다 문제가 생겼어요</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-slate-600">
          입력하던 내용이나 진행 중인 운송은 그대로예요.
          <br className="hidden sm:block" /> 다시 시도하면 대부분 바로 돌아와요.
        </p>
        <div className="mt-7 flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-indigo-700 px-6 text-[16px] font-bold text-white hover:bg-indigo-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 11-2.3-5.7M20 4v5h-5" /></svg>
            다시 시도
          </button>
          <a
            href={home}
            className="inline-flex h-12 items-center justify-center rounded-lg px-6 text-[15px] font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
          >
            처음 화면으로
          </a>
        </div>
        <p className="mt-5 text-[14px] text-slate-500">계속 같은 화면이 나오면 새로고침하거나 고객센터로 알려 주세요.</p>
        {import.meta.env.DEV && (
          <pre className="mt-6 max-w-full overflow-x-auto rounded-md bg-slate-100 px-3 py-2 text-left text-[14px] text-slate-600">{String(error?.message ?? error)}</pre>
        )}
      </div>
    )
  }
}

/** 휴게소에 세워 둔 화물차 + 휴게소 표지판 + 김 나는 커피 (꾸밈, 동작 줄이기 시 김 멈춤) */
function RestStop() {
  return (
    <svg viewBox="0 0 320 170" className="h-auto w-full max-w-[320px]" aria-hidden="true">
      {/* 하늘 · 해 */}
      <rect x="0" y="0" width="320" height="170" rx="16" fill="#EEF2FF" />
      <circle cx="262" cy="42" r="16" fill="#FDE68A" />
      {/* 먼 산 */}
      <path d="M0 112 L52 70 L92 98 L140 58 L196 104 L240 76 L320 110 V170 H0 Z" fill="#C7D2FE" opacity="0.7" />
      {/* 휴게소 건물 */}
      <rect x="182" y="78" width="104" height="44" rx="4" fill="#FFFFFF" stroke="#CBD5E1" />
      <rect x="182" y="72" width="104" height="10" rx="3" fill="#4338CA" />
      <rect x="194" y="92" width="22" height="18" rx="2" fill="#BFDBFE" />
      <rect x="224" y="92" width="22" height="30" rx="2" fill="#E2E8F0" />
      <rect x="254" y="92" width="22" height="18" rx="2" fill="#BFDBFE" />
      {/* 휴게소 표지판 */}
      <rect x="128" y="42" width="44" height="30" rx="4" fill="#166534" />
      <text x="150" y="61" textAnchor="middle" fontSize="11" fontWeight="700" fill="#FFFFFF">휴게소</text>
      <rect x="148" y="72" width="4" height="50" fill="#64748B" />
      {/* 도로 · 주차선 */}
      <rect x="0" y="122" width="320" height="48" fill="#334155" />
      <path d="M0 146 H320" stroke="#F8FAFC" strokeWidth="3" strokeDasharray="18 14" opacity="0.7" />
      {/* 세워 둔 화물차 (왼쪽) */}
      <g transform="translate(22 82)">
        <rect x="34" y="6" width="74" height="34" rx="2" fill="#FFFFFF" stroke="#94A3B8" />
        <rect x="34" y="28" width="74" height="4" fill="#4338CA" />
        <path d="M6 40 V20 Q6 10 16 10 H34 V40 Z" fill="#E0E7FF" stroke="#94A3B8" />
        <path d="M10 22 Q11 14 18 14 H30 V24 H10 Z" fill="#93C5FD" />
        <rect x="2" y="34" width="12" height="5" rx="2" fill="#475569" />
        <rect x="4" y="40" width="106" height="5" rx="1.5" fill="#1E293B" />
        <circle cx="22" cy="46" r="8" fill="#111827" /><circle cx="22" cy="46" r="3" fill="#94A3B8" />
        <circle cx="90" cy="46" r="8" fill="#111827" /><circle cx="90" cy="46" r="3" fill="#94A3B8" />
      </g>
      {/* 커피 + 김 */}
      <g transform="translate(150 98)">
        <path d="M0 0 H18 L16 20 H2 Z" fill="#FFFFFF" stroke="#94A3B8" />
        <rect x="-1" y="-3" width="20" height="4" rx="1.5" fill="#B45309" />
        <path d="M18 5 q7 1 5 7 q-1 4 -6 4" fill="none" stroke="#94A3B8" strokeWidth="2" />
        <g className="rest-steam" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" fill="none" opacity="0.8">
          <path d="M5 -8 q-3 -5 0 -10 q3 -5 0 -10" />
          <path d="M12 -8 q-3 -5 0 -10 q3 -5 0 -10" />
        </g>
      </g>
    </svg>
  )
}
