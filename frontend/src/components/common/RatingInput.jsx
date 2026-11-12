import { useState } from 'react'
import { Button, FOCUS } from './ui'

/*
 * 공통 부품 RatingInput (1-4, P6-3): 별점 1~5 + 한 줄 평
 * - 별은 라디오 묶음이라 키보드 ←→ 로도 고를 수 있음
 * - onSubmit({ score, comment }) 이 실패하면 부모가 오류를 보여 줌 (여기선 버튼만 잠금)
 */
export default function RatingInput({ targetName, busy = false, onSubmit }) {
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
