import { useState } from 'react'
import { FOCUS } from '../../../components/common/ui'
import { CTA } from '../open-detail/ctaStyle'
import { BTN_SECONDARY } from '../trip-row/tripStyle'
import CompleteForm from './CompleteForm'
import { Icon } from '../../../components/common/consoleIcons'
import { ROLE, headlineOf, isFinal, leftOf, phaseOf, stepsOf } from './trip'

/*
 * 카드 왼쪽(휴대폰은 위): 지금 할 일
 * ① 머리글 "다음 할 일 + 마감" (카드 포커스 자리) + 남은 시간 ② "지금: ○○" ③ 도착했으면 완료 입력
 * ④ 큰 버튼 하나 — 단계와 상관없이 같은 자리 · 같은 요소 (도착 뒤에는 form 속성으로 완료 폼을 보냄)
 *    → 단계가 바뀌어도 버튼이 다시 만들어지지 않아 포커스가 그대로 (부르는 쪽도 처리 뒤 이 버튼으로 포커스)
 * ⑤ 오류 칸(늘 그려 둔 role="alert") ⑥ [길찾기] [전화] ⑦ 메모 · 요청 사항 ⑧ 단계 줄 (움직임 없음)
 * 처리 중: disabled 가 아니라 aria-busy · aria-disabled + 클릭만 막음 (포커스가 버튼에 남게, 두 번 누름은 부르는 쪽이 막음)
 */
const BIG = `${CTA.main} max-sm:h-14 max-sm:text-[22px] max-sm:leading-7`
const NOTE = 'mt-2.5 border-l-4 border-neutral-900 bg-neutral-100 px-3 py-2.5 text-[17px] font-extrabold leading-6 text-neutral-900 break-words'
const NOTE_LABEL = 'block text-[15px] font-bold leading-5 text-neutral-600'
const TWO = `${BTN_SECONDARY} w-full`

export default function ActionPanel({ d, tg, entry, now, busy, error, ids, onDepart, onArrive, onComplete, onReload }) {
  // 완료 폼 검사 문구: 그 지점에서만 보임 (지점이 바뀌면 자연히 사라짐)
  const [formError, setFormError] = useState({ key: null, msg: '' })
  const v = tg.visit
  const formId = `${ids.btn}-form`
  const role = ROLE[tg.role] ?? ROLE.PICKUP
  const left = leftOf(tg, now)
  const accepted = d.assignmentStatus === 'ACCEPTED'

  // 큰 버튼 하나: 출발 전 = 출발하기 / 지점을 못 받음 = 불러오는 중 · 다시 불러오기 / 도착 전 = ○○ 도착했어요 / 도착 뒤 = ○○ 완료
  let big
  let note = ''
  if (accepted) big = { label: '출발하기', onClick: onDepart }
  else if (!v) {
    const waiting = !entry || entry.loading
    if (!waiting) note = entry.error || (Array.isArray(entry.visits) && entry.visits.length === 0 ? '지점 정보를 불러오지 못했어요. 다시 불러와 주세요.' : '지금 지점을 찾지 못했어요. 다시 불러와 주세요.')
    big = waiting ? { label: '지점 불러오는 중…', wait: true } : { label: '지점 다시 불러오기', onClick: onReload }
  } else if (!tg.arrived) big = { label: `${role.place} 도착했어요`, onClick: () => onArrive(v) }
  else big = { label: role.done, submit: true }
  const blocked = busy || big.wait
  const msg = (v && formError.key === v.executionId && formError.msg) || error || note

  const mapAddr = tg.arrived ? null : tg.address
  const steps = stepsOf(d, entry?.visits, tg)

  return (
    // 넓은 화면(1600px 판)에서도 글 · 버튼이 너무 길어지지 않게 내용은 720px 까지 (남는 폭은 오른쪽 운송 정보 칸이 가져감)
    <div className="px-4 pb-5 pt-4 sm:px-6 sm:pb-6 sm:pt-5">
      <div className="max-w-[720px]">
        <h2 id={ids.heading} tabIndex={-1} className={`rounded-none text-[22px] font-black leading-[30px] text-neutral-900 sm:text-[26px] sm:leading-[34px] ${FOCUS}`}>
          {headlineOf(tg)}
          {left && (
            <>
              {' '}
              <span className={`mt-0.5 block text-[18px] font-black leading-[26px] tabular-nums sm:mt-0 sm:inline sm:leading-7 ${left.tone}`}>
                <span aria-hidden="true" className="hidden sm:inline">· </span>{left.text}
              </span>
            </>
          )}
        </h2>
        <p className="mt-1 text-[17px] font-extrabold leading-6 text-neutral-700">지금: <b className="font-black text-blue-700">{phaseOf(d, tg)}</b></p>
  
        {v && tg.arrived && (
          <CompleteForm key={v.executionId} id={formId} v={v} final={isFinal(d, v)}
            onInvalid={(m) => setFormError({ key: v.executionId, msg: m })}
            onSubmit={(body) => onComplete(v, body)} />
        )}
  
        <button
          id={ids.btn}
          type={big.submit ? 'submit' : 'button'}
          form={big.submit ? formId : undefined}
          aria-busy={blocked || undefined}
          aria-disabled={blocked || undefined}
          aria-describedby={msg ? ids.error : undefined}
          onClick={(e) => {
            if (blocked) { e.preventDefault(); return }
            big.onClick?.()
          }}
          className={`${BIG} mt-3.5 sm:mt-4`}
        >
          {busy ? '처리 중…' : big.label}
        </button>
  
        {/* 처리 실패 · 입력 확인 문구 (늘 그려 둔 칸에 문구만 넣고 뺌) */}
        <div role="alert">
          {/* 기사 화면 오류 줄 (작은모양_통일 규칙 9: 경고 그림 + red-700 16px 800, 상자 없음) */}
          {msg && (
            <p id={ids.error} className="mt-3 flex scroll-mt-20 items-start gap-2 break-words text-[16px] font-extrabold leading-6 text-red-700">
              <Icon name="warn" className="mt-0.5" /><span className="min-w-0">{msg}</span>
            </p>
          )}
        </div>
  
        {(mapAddr || tg.phone) && (
          <div className={`mt-2 grid gap-2 ${mapAddr && tg.phone ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {mapAddr && (
              <a href={`https://map.kakao.com/link/search/${encodeURIComponent(mapAddr)}`} target="_blank" rel="noreferrer"
                aria-label={`${mapAddr} 길찾기 (카카오맵, 새 창)`} className={TWO}>
                <Icon name="map" />길찾기
              </a>
            )}
            {tg.phone && (
              <a href={`tel:${tg.phone}`} aria-label={`${role.phone} ${tg.phone}`} className={TWO}>
                <Icon name="phone" /><span className="min-w-0 truncate">{role.phone}</span>
              </a>
            )}
          </div>
        )}
  
        {tg.memo && <p className={NOTE}><span className={NOTE_LABEL}>{role.memo}</span>{tg.memo}</p>}
        {d.notes && <p className={NOTE}><span className={NOTE_LABEL}>요청 사항</span>{d.notes}</p>}
  
        <ol aria-label="진행 단계" className="mt-4 border-t border-neutral-300 pt-3 text-[16px] font-bold leading-[26px] text-neutral-700">
          {steps.map((s, i) => (
            <li key={i} aria-current={s.kind === 'cur' ? 'step' : undefined} className="inline">
              {i > 0 && <span aria-hidden="true" className="mx-1.5 text-neutral-500">→</span>}
              <span className={`whitespace-nowrap tabular-nums ${s.kind === 'cur' ? 'font-black text-blue-700' : s.kind === 'todo' ? 'text-neutral-500' : ''}`}>{s.text}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}
