import { useState } from 'react'
import { Button, FOCUS } from './ui'

/*
 * 공통 부품 RatingInput (1-4, P6-3): 별점 1~5 + 한 줄 평
 * - 별은 라디오 묶음이라 키보드 ←→ 로도 고를 수 있음
 * - onSubmit({ score, comment }) 이 실패하면 부모가 오류를 보여 줌 (여기선 버튼만 잠금)
 * - tone="console"(기사 화면): 모양만 다름 — 별 칸 48px · 모서리 0 · 입력 48px 2px 검정 · 검정 48px 버튼.
 *   라디오(같은 name · "n점" 이름) · 탭 한 번 · 방향키 · 보내는 값은 기본과 같음.
 *   포커스 표시는 FOCUS 그대로: 라디오를 숨기지 않고 별 칸 크기로 투명하게 깔아 그 위에 링을 그림
 * - tone="office"(화주 요청 상세): 별 칸 40px · 마우스 올리면 1.1배 · 고르면 왼쪽부터 30ms 차이로 노랗게(amber-600) · 입력 44px · 남색 44px 버튼.
 *   라디오 · 방향키 · 보내는 값은 기본과 같음. 움직임 줄이기면 바로
 */
export default function RatingInput({ targetName, busy = false, tone, onSubmit }) {
  const [score, setScore] = useState(0)
  const [hover, setHover] = useState(0)
  const [comment, setComment] = useState('')
  const shown = hover || score
  const name = `rating-${targetName ?? 'target'}`

  const submit = (e) => {
    e.preventDefault()
    if (!score) return
    onSubmit({ score, comment: comment.trim() || null })
  }

  if (tone === 'console') {
    return (
      <form onSubmit={submit} className="space-y-3">
        <fieldset>
          <legend className="text-[17px] font-extrabold leading-6 text-neutral-900">{targetName ? `${targetName}님은 어땠나요?` : '별점을 골라 주세요'}</legend>
          <div className="mt-1.5 flex items-center gap-1" onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n} className="relative grid h-12 w-12 cursor-pointer place-items-center" onMouseEnter={() => setHover(n)}>
                <input type="radio" name={name} value={n} checked={score === n} onChange={() => setScore(n)}
                  className={`absolute inset-0 m-0 h-full w-full cursor-pointer appearance-none rounded-none bg-transparent ${FOCUS}`} />
                <span className={`pointer-events-none relative ${n <= shown ? 'text-amber-500' : 'text-neutral-300'}`} aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="32" height="32" fill="currentColor"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z" /></svg>
                </span>
                <span className="sr-only">{n}점</span>
              </label>
            ))}
            <span className="ml-2 text-[16px] font-extrabold tabular-nums text-neutral-900">{shown ? `${shown}점` : ''}</span>
          </div>
        </fieldset>
        <label className="block text-[17px] font-extrabold leading-6 text-neutral-900">
          한 줄 평 <span className="font-bold text-neutral-600">(선택)</span>
          <input value={comment} onChange={(e) => setComment(e.target.value)} maxLength={200} placeholder="예: 시간 약속을 잘 지켜 주셨어요"
            className={`mt-1.5 block h-12 w-full rounded-none border-2 border-neutral-900 bg-white px-3 text-[18px] font-bold text-neutral-900 placeholder:font-semibold placeholder:text-neutral-500 ${FOCUS}`} />
        </label>
        {/* ui.jsx Button 과 같은 busy 규칙: 색 · 포커스 그대로, 누름만 막고 aria-busy · aria-disabled */}
        <button
          type="submit"
          disabled={!score}
          aria-busy={busy || undefined}
          aria-disabled={busy || undefined}
          onClick={busy ? (e) => e.preventDefault() : undefined}
          className={`inline-flex h-12 w-full items-center justify-center rounded-none bg-neutral-900 px-4 text-[16px] font-extrabold leading-6 text-white transition-colors hover:bg-neutral-700 active:bg-neutral-800 motion-reduce:transition-none disabled:cursor-not-allowed disabled:bg-neutral-300 disabled:text-neutral-600 disabled:hover:bg-neutral-300 aria-busy:cursor-progress ${FOCUS}`}
        >
          {busy ? '남기는 중…' : '평가 남기기'}
        </button>
      </form>
    )
  }

  if (tone === 'office') {
    return (
      <form onSubmit={submit} className="space-y-3">
        <fieldset>
          <legend className="text-[15px] font-semibold leading-[22px] text-gray-800">{targetName ? `${targetName}님은 어땠나요?` : '별점을 골라 주세요'}</legend>
          <div className="mt-1.5 flex items-center gap-1" onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n} className="group cursor-pointer" onMouseEnter={() => setHover(n)}>
                <input type="radio" name={name} value={n} checked={score === n} onChange={() => setScore(n)} className="peer sr-only" />
                <span
                  style={{ transitionDelay: n <= shown ? `${(n - 1) * 30}ms` : '0ms' }}
                  className={`grid h-10 w-10 place-items-center rounded-lg transition-[color,scale] duration-(--co-d1) ease-(--co-eio) motion-safe:group-hover:scale-110 motion-reduce:transition-none peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-600 ${n <= shown ? 'text-amber-600' : 'text-gray-300'}`}
                  aria-hidden="true"
                >
                  <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z" /></svg>
                </span>
                <span className="sr-only">{n}점</span>
              </label>
            ))}
            <span className="ml-2 text-[14px] font-semibold tabular-nums text-gray-700">{shown ? `${shown}점` : ''}</span>
          </div>
        </fieldset>
        <label className="block text-[15px] font-semibold text-gray-800">
          한 줄 평 <span className="font-medium text-gray-600">(선택)</span>
          <input value={comment} onChange={(e) => setComment(e.target.value)} maxLength={200} placeholder="예: 시간 약속을 잘 지켜 주셨어요"
            className="mt-1.5 block h-11 w-full rounded-lg border border-gray-300 bg-white px-3.5 text-[15px] font-normal text-gray-900 outline-none placeholder:text-gray-500 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600" />
        </label>
        {/* busy 규칙은 Button 과 같음: 색 · 포커스 그대로, 누름만 막고 aria-busy · aria-disabled */}
        <button
          type="submit"
          disabled={!score}
          aria-busy={busy || undefined}
          aria-disabled={busy || undefined}
          onClick={busy ? (e) => e.preventDefault() : undefined}
          className={`inline-flex h-11 w-full items-center justify-center rounded-lg border px-4 text-[15px] font-semibold transition-colors duration-(--co-d1) motion-reduce:transition-none aria-busy:cursor-progress ${score ? 'border-indigo-700 bg-indigo-700 text-white hover:bg-indigo-800' : 'cursor-not-allowed border-gray-200 bg-gray-100 text-gray-600'} ${FOCUS}`}
        >
          {busy ? '남기는 중…' : '평가 남기기'}
        </button>
      </form>
    )
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <fieldset>
        <legend className="text-[14px] font-semibold text-slate-700">{targetName ? `${targetName}님은 어땠나요?` : '별점을 골라 주세요'}</legend>
        <div className="mt-1 flex items-center gap-1" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer" onMouseEnter={() => setHover(n)}>
              <input type="radio" name={name} value={n} checked={score === n} onChange={() => setScore(n)} className="peer sr-only" />
              <span className={`grid h-10 w-10 place-items-center rounded-lg peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-600 ${n <= shown ? 'text-amber-400' : 'text-slate-300'}`} aria-hidden="true">
                <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z" /></svg>
              </span>
              <span className="sr-only">{n}점</span>
            </label>
          ))}
          <span className="ml-2 text-[14px] font-semibold tabular-nums text-slate-700">{shown ? `${shown}점` : ''}</span>
        </div>
      </fieldset>
      <label className="block text-[14px] font-semibold text-slate-700">
        한 줄 평 <span className="font-normal text-slate-500">(선택)</span>
        <input value={comment} onChange={(e) => setComment(e.target.value)} maxLength={200} placeholder="예: 시간 약속을 잘 지켜 주셨어요"
          className={`mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-[15px] font-normal ${FOCUS}`} />
      </label>
      <Button type="submit" busy={busy} disabled={!score} className="w-full">{busy ? '남기는 중…' : '평가 남기기'}</Button>
    </form>
  )
}
