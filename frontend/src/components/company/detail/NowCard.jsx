import { useState } from 'react'
import { FOCUS } from '../../common/ui'
import { CARD, ENTER, enterDelay } from '../office'
import { OfficeIcon, Swap } from '../OfficeParts'
import { hhmm } from '../shipmentRow'
import { nowText, stepsOf } from './detailText'

/*
 * ① 지금 (시안 화주요청상세 1번 "왼쪽 ① 지금")
 * 제목 20px + 경과(회색) · 설명 한 줄 → 경고(있을 때, 옅은 빨강 줄) → 단계(편도 6개 · 왕복 7개, 시각 아래) → "HH:MM 확인 · 30초마다 자동 [새로고침]"
 * - 제목은 role=status (자동 확인으로 바뀌면 읽힘, 포커스는 옮기지 않음). 선정 · 배차 · 완료 확인 · 취소 뒤에는 부모가 이 제목으로 포커스
 * - 단계가 넘어가면: 새로 끝난 단계 선이 왼쪽부터 채워짐(400ms, 단계마다 120ms) + 점 0.92 → 1 → 지금 단계 점에 고리 한 번(700ms)
 * - 제목 · 설명이 바뀌면 4px 올라오며 바뀜. 움직임 줄이기면 바로
 * - 새로고침: 아이콘이 불러오는 동안 한 바퀴 (반복 없음)
 */
const ACTIVE = ['REQUESTED', 'ASSIGNED', 'PICKED_UP', 'DELIVERED']
const SR = { done: '끝남', cur: '지금', todo: '아직' }

export default function NowCard({ data, now, arriveMs, visits, headRef, updatedAt, spin, onReload }) {
  const t = nowText(data, now, arriveMs, visits)
  const { steps, done, cur } = stepsOf(data, now, arriveMs, visits)
  const last = steps.length - 1

  // 끝난 단계 수가 늘어난 순간 (자동 확인 · 선정 뒤): 그 사이 단계만 움직임
  const [prevDone, setPrevDone] = useState(done)
  const [fx, setFx] = useState(null) // { from, to, k }
  if (prevDone !== done) {
    setPrevDone(done)
    if (done > prevDone) setFx({ from: prevDone, to: done, k: (fx?.k ?? 0) + 1 })
  }

  return (
    <section aria-labelledby="now-h" className={`${CARD} ${ENTER}`} style={enterDelay(1)}>
      <div className="px-5 pt-[18px]">
        {/* tabIndex -1: 선정 · 직접 배차 · 완료 확인 · 취소 뒤 스크립트로 포커스를 옮겨 오는 자리 (Tab 순서에는 안 들어감) */}
        <h2 id="now-h" ref={headRef} tabIndex={-1} className={`rounded text-[20px] font-bold leading-7 text-gray-900 ${FOCUS}`}>
          <span role="status"><Swap value={t.head} /></span>
          {/* 경과 시간은 live 영역 밖 → 1분마다 다시 읽히지 않음 */}
          <span className="text-[15px] font-medium text-gray-600">{t.extra}</span>
        </h2>
        <p className="mt-0.5 text-[15px] leading-[22px] text-gray-600"><Swap value={t.sub} className="block" /></p>
      </div>

      {t.warn && (
        <p className="mt-3.5 flex items-start gap-2 bg-red-50 px-5 py-2.5 text-[15px] font-semibold leading-[22px] text-red-700">
          <OfficeIcon name="warn" className="mt-px" />{t.warn}
        </p>
      )}

      {data.status === 'CANCELLED' ? <div className="h-[18px]" /> : (
        <ol aria-label="진행 단계" className={`grid px-5 pb-4 pt-5 ${steps.length === 7 ? 'grid-cols-7' : 'grid-cols-6'}`}>
          {steps.map((s, i) => {
            const just = !!fx && i >= fx.from && i < fx.to
            const ring = !!fx && i === cur && fx.to === done
            const lineEnd = i === last ? 'right-auto w-1.5' : 'right-0'
            return (
              <li key={`${i}-${just || ring ? fx.k : 0}`} aria-current={s.state === 'cur' ? 'step' : undefined} className="relative min-w-0 pr-2 pt-[22px]">
                <span aria-hidden="true" className={`absolute top-[5px] h-0.5 bg-gray-200 ${i === 0 ? 'left-1.5' : 'left-0'} ${lineEnd}`} />
                {s.state === 'done' && (
                  <span aria-hidden="true" style={just ? { animationDelay: `${(i - fx.from) * 120}ms` } : undefined}
                    className={`absolute top-[5px] h-0.5 origin-left bg-indigo-700 ${i === 0 ? 'left-1.5' : 'left-0'} ${lineEnd} ${just ? 'motion-safe:animate-[co-fill_400ms_var(--co-eo)_both]' : ''}`} />
                )}
                <i aria-hidden="true" style={just ? { animationDelay: `${(i - fx.from) * 120}ms` } : ring ? { animationDelay: '300ms' } : undefined}
                  className={`absolute left-0 rounded-full ${s.state === 'cur' ? '-top-px h-3.5 w-3.5 border-[3px] border-indigo-700 bg-white' : s.state === 'done' ? 'top-0 h-3 w-3 border-2 border-indigo-700 bg-indigo-700' : 'top-0 h-3 w-3 border-2 border-gray-300 bg-white'} ${
                    just ? 'motion-safe:animate-[co-pop_var(--co-d2)_var(--co-eo)_both]' : ring ? 'motion-safe:animate-[co-ring_700ms_var(--co-eo)_both]' : ''}`} />
                <b className={`block text-[14px] font-semibold leading-5 ${s.state === 'cur' ? 'text-indigo-700' : s.state === 'done' ? 'text-gray-900' : 'text-gray-600'}`}>
                  {s.label}<span className="sr-only"> {SR[s.state]}</span>
                </b>
                <span className={`block text-[14px] leading-5 tabular-nums ${s.state === 'cur' ? 'font-semibold text-indigo-700' : s.state === 'done' ? 'text-gray-700' : 'text-gray-600'}`}>
                  {s.text || ' '}{s.gap && <span aria-hidden="true"> · {s.gap}</span>}
                </span>
                {/* 낭독기: 걸린 시간은 단계 이름 · 시각 뒤에 문장으로 ("요청 등록 뒤 45분") */}
                {s.gap && <span className="sr-only">{`${s.prev} 뒤 ${s.gap}`}</span>}
              </li>
            )
          })}
        </ol>
      )}

      {ACTIVE.includes(data.status) && updatedAt && (
        <p className="flex flex-wrap items-center gap-x-2 border-t border-gray-100 px-5 py-1 text-[14px] leading-5 tabular-nums text-gray-600">
          <Swap value={updatedAt}>{hhmm(updatedAt)} 확인</Swap> · 30초마다 자동
          <button type="button" onClick={onReload} className={`inline-flex min-h-10 items-center gap-1 rounded px-1 font-semibold text-gray-700 underline underline-offset-4 hover:text-gray-900 ${FOCUS}`}>
            <span key={spin} className={`inline-flex ${spin ? 'motion-safe:animate-[co-turn_600ms_var(--co-eio)_1]' : ''}`}>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 10-2.3 5.7M20 4v7h-7" /></svg>
            </span>
            새로고침
          </button>
        </p>
      )}
    </section>
  )
}
