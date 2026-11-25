import { Component } from 'react'

/*
 * 화면을 그리다 에러가 나면 앱 전체가 하얘지는 대신 이 안내를 보여 줌
 * 모양: 화주 사무용 판과 같은 결 — 흰 판(16px 모서리 · 1px 괘선 · 아주 옅은 그림자) 하나에
 *   아이콘 타일(트럭 + 빨강 ! 배지) · 제목 · 설명 · [다시 시도] [처음 화면으로] · 아래 구분선 + 도움말 한 줄
 *   판은 처음 한 번 8px 올라오며 나타남(움직임 줄이기면 바로)
 * - [다시 시도]: 이 영역만 다시 그림 / [처음 화면으로]: 홈으로 새로 불러옴
 * - 레이아웃은 그대로 두고 본문만 감쌈 (CompanyLayout · DriverLayout), 화면을 옮기면 자동으로 다시 그림(key)
 * - 개발 서버에서만 에러 내용을 접힌 칸(자세히 보기)으로 보여 줌
 */
const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2'
const BTN = `inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg border px-5 text-[15px] font-semibold shadow-[0_1px_2px_rgba(16,24,40,0.05)] transition-colors motion-reduce:transition-none ${FOCUS}`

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
      <div role="alert" className="mx-auto flex min-h-[60vh] w-full max-w-[520px] items-center px-4 py-10">
        <div className="w-full rounded-2xl border border-gray-200 bg-white px-6 pb-6 pt-9 text-center shadow-[0_1px_2px_rgba(16,24,40,0.04)] motion-safe:animate-[co-up_var(--co-d3)_var(--co-eo)_both] sm:px-10">
          <Mark />
          <h1 className="mt-5 text-[22px] font-bold leading-8 tracking-[-0.01em] text-gray-900">화면을 불러오다 문제가 생겼어요</h1>
          <p className="mt-2 text-[15px] leading-6 text-gray-600">
            입력하던 내용이나 진행 중인 운송은 그대로예요.<br />다시 시도하면 대부분 바로 돌아와요.
          </p>
          <div className="mt-7 flex flex-col-reverse gap-2 sm:flex-row sm:justify-center">
            <a href={home} className={`${BTN} border-gray-300 bg-white text-gray-800 hover:bg-gray-50`}>처음 화면으로</a>
            <button type="button" onClick={() => this.setState({ error: null })} className={`${BTN} border-indigo-700 bg-indigo-700 text-white hover:border-indigo-800 hover:bg-indigo-800`}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 11-2.3-5.7M20 4v5h-5" /></svg>
              다시 시도
            </button>
          </div>
          <p className="mt-7 border-t border-gray-100 pt-4 text-[14px] leading-5 text-gray-600">계속 같은 화면이 나오면 새로고침하거나 고객센터로 알려 주세요.</p>
          {import.meta.env.DEV && (
            <details className="mt-3 text-left">
              <summary className={`cursor-pointer rounded text-center text-[14px] font-semibold text-gray-600 hover:text-gray-900 ${FOCUS}`}>오류 내용 (개발 서버에서만)</summary>
              <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-gray-50 px-3 py-2 text-[14px] leading-5 text-gray-700 ring-1 ring-inset ring-gray-200">{String(error?.message ?? error)}</pre>
            </details>
          )}
        </div>
      </div>
    )
  }
}

/** 아이콘 타일: 옅은 남색 64px 타일 안 트럭 선 그림 + 오른쪽 위 빨강 ! 배지 (꾸밈) */
function Mark() {
  return (
    <span aria-hidden="true" className="relative mx-auto grid size-16 place-items-center rounded-2xl bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-100">
      <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 6h11v10H3zM14 9.5h3.8L21 13v3h-7M7 18.5a1.8 1.8 0 100-3.6 1.8 1.8 0 000 3.6zM17.5 18.5a1.8 1.8 0 100-3.6 1.8 1.8 0 000 3.6" />
      </svg>
      <span className="absolute -right-1.5 -top-1.5 grid size-6 place-items-center rounded-full bg-red-600 text-[14px] font-black leading-none text-white ring-[3px] ring-white">!</span>
    </span>
  )
}
