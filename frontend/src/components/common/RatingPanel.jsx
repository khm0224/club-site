import { useCallback, useEffect, useState } from 'react'
import { errorMessage } from '../../api/axios'
import { Alert } from './ui'
import RatingInput from './RatingInput'
import { dateTime } from '../../utils/format'

/*
 * P6-3 완료된 운송의 평가 칸 (기사 운송 내역 · 화주 요청 상세 공용)
 * load(): 평가 상태 { canRate, targetName, mine, received } / submit(body): 평가 남기기
 * - 남길 수 있으면 RatingInput, 이미 남겼으면 내 평가, 상대가 남긴 평가도 함께
 */
// tone="console"(기사 화면): 모서리 0 · neutral 색 · 줄 글자 15px 이상 · 오류는 console 오류 줄. 기본 모양은 그대로
export default function RatingPanel({ load, submit, className = '', tone }) {
  const [state, setState] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const reload = useCallback(async () => {
    try {
      const res = await load()
      setState(res.data)
    } catch (err) {
      setError(errorMessage(err))
    }
  }, [load])

  useEffect(() => { Promise.resolve().then(reload) }, [reload])

  const onSubmit = async (body) => {
    setBusy(true)
    setError('')
    try {
      await submit(body)
      await reload()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (tone === 'console') {
    if (!state) return error ? <Alert live tone="console" className={className}>{error}</Alert> : null
    if (!state.canRate && !state.mine && !state.received) return null
    return (
      <section aria-label="평가" className={`rounded-none border border-neutral-300 bg-white p-4 ${className}`}>
        <h3 className="text-[18px] font-black leading-7 text-neutral-900">{state.targetName ? `${state.targetName}님과 서로 남긴 평가` : '평가'}</h3>
        <Alert live tone="console" className="mt-2">{error}</Alert>
        {state.canRate && <div className="mt-2"><RatingInput tone="console" targetName={state.targetName} busy={busy} onSubmit={onSubmit} /></div>}
        {state.mine && <ConsoleRatingLine title={`내가 ${state.mine.ratedName}님에게 남긴 평가`} r={state.mine} />}
        {state.received && <ConsoleRatingLine title={`${state.received.raterName}님이 나에게 남긴 평가`} r={state.received} />}
      </section>
    )
  }

  if (!state) return error ? <Alert live className={className}>{error}</Alert> : null
  if (!state.canRate && !state.mine && !state.received) return null

  return (
    <section aria-label="평가" className={`rounded-lg border border-slate-200 bg-white p-4 ${className}`}>
      <h3 className="text-[15px] font-bold text-slate-900">{state.targetName ? `${state.targetName}님과 서로 남긴 평가` : '평가'}</h3>
      <Alert live className="mt-2">{error}</Alert>
      {state.canRate && <div className="mt-2"><RatingInput targetName={state.targetName} busy={busy} onSubmit={onSubmit} /></div>}
      {/* 누가 누구에게 남긴 점수인지 이름으로 (평가는 사람 단위) */}
      {state.mine && <RatingLine title={`내가 ${state.mine.ratedName}님에게 남긴 평가`} r={state.mine} />}
      {state.received && <RatingLine title={`${state.received.raterName}님이 나에게 남긴 평가`} r={state.received} />}
    </section>
  )
}

// 기사 화면 한 줄: 누가 · 언제 15px 700 neutral-600 / 별 · 점수 · 한 줄 평 16px
function ConsoleRatingLine({ title, r }) {
  return (
    <div className="mt-3 border-t border-neutral-300 pt-3 text-[16px] leading-6">
      <p className="text-[15px] font-bold text-neutral-600">{title} · {dateTime(r.createdAt)}</p>
      <p className="mt-0.5 font-bold text-neutral-900"><span className="text-amber-500" aria-hidden="true">{'★'.repeat(r.score)}<span className="text-neutral-300">{'★'.repeat(5 - r.score)}</span></span>
        <span className="ml-1.5 font-black tabular-nums">{r.score}점</span>{r.comment && <span className="ml-2 text-neutral-700">“{r.comment}”</span>}</p>
    </div>
  )
}

function RatingLine({ title, r }) {
  return (
    <div className="mt-3 text-[14px]">
      <p className="text-[13px] font-semibold text-slate-500">{title} · {dateTime(r.createdAt)}</p>
      <p className="mt-0.5"><span className="text-amber-500" aria-hidden="true">{'★'.repeat(r.score)}<span className="text-slate-300">{'★'.repeat(5 - r.score)}</span></span>
        <span className="ml-1.5 font-semibold tabular-nums">{r.score}점</span>{r.comment && <span className="ml-2 text-slate-700">“{r.comment}”</span>}</p>
    </div>
  )
}
