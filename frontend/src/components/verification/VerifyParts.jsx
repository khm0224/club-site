import { cloneElement, createContext, useCallback, useContext, useEffect, useId, useImperativeHandle, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { confirmPhoneCode, requestPhoneCode } from '../../api/verificationApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, FOCUS, buttonClass } from '../common/ui'
import { phoneFormat } from '../../utils/format'
import { CARD, EASE_COLOR, officeBtn } from '../company/office'

// 인증 화면 공통 조각 (VERIFICATION_ROADMAP.md 7장)
// 모양은 다른 업무 화면과 같게: 흰 판(rounded-lg + 테두리) · 판 머리(제목 · 설명) · 라벨 고정 폭 줄
//
// skin="office" (화주 인증 · 화주 운송 요청의 인증 안내만): 화주 사무용 겉모양 (company/office.js · 3차 시안 사무용 규칙)
// VerifyShell 에 주면 판 안 부품(Headline · LineField · LineInput · PrimaryAction · PhoneVerify · ResultView · ApprovedView)이 context 로 따라감
// 판 밖 DemoFill · VerifyRequired 는 prop 으로. 기본값 'default' = 기사 화면 그대로 (기존 모양 코드는 그대로 둠)
// 흐름 · 포커스 · 스크롤 · 문구는 두 모양이 같음 — 겉모양만 다름
const SkinContext = createContext('default')
const useOffice = () => useContext(SkinContext) === 'office'

/** 인증 화면 머리 타일 아이콘 (방패 + 체크) */
const VERIFY_ICON = 'M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6zM9 12l2 2 4-4'

/**
 * 인증 안 된 계정에 레이아웃 상단에 보여주는 안내 띠 — 화면에서 가장 먼저 눈에 들어오게
 * 왼쪽 굵은 색 막대 + 아이콘 타일(처음 한 번 퍼지는 고리) + 두 줄 글 + 큰 버튼
 * 인증 전 = 주황, 거절 = 빨강
 * reverify: 승인은 그대로인데 이름 · 연락처를 바꿔서 본인인증만 풀린 계정 (주황, 문구만 다름)
 */
export function VerifyBanner({ status, to, what, reverify = false, skin = 'default' }) {
  const rejected = !reverify && status === 'REJECTED'
  const title = reverify ? '본인인증을 다시 해 주세요' : rejected ? '인증이 거절됐어요' : '아직 인증 전이에요'
  const desc = reverify
    ? `이름이나 연락처가 바뀌어서 휴대폰 본인인증이 풀렸어요. ${what ? `다시 인증해야 ${what}할 수 있어요.` : '바뀐 번호로 다시 인증해 주세요.'}`
    : rejected ? `사유를 확인하고 고쳐서 다시 신청하면 ${what}할 수 있어요.` : `인증을 마쳐야 ${what}할 수 있어요. 몇 분이면 끝나요.`
  const action = reverify ? '본인인증 하기' : rejected ? '다시 신청하기' : '지금 인증하기'
  if (skin === 'office') {
    return (
      <OfficeBand tone={rejected ? 'red' : 'amber'} icon={VERIFY_ICON} title={title} desc={desc}>
        <Link to={to} className={`${officeBtn('primary', 'md')} w-full sm:w-auto`}>{action}</Link>
      </OfficeBand>
    )
  }
  const c = rejected
    ? { box: 'border-rose-300 bg-rose-50 before:bg-rose-500', tile: 'bg-rose-500 text-white', ring: 'bg-rose-400', title: 'text-rose-900', desc: 'text-rose-800' }
    : { box: 'border-amber-300 bg-amber-50 before:bg-amber-500', tile: 'bg-amber-500 text-white', ring: 'bg-amber-400', title: 'text-amber-950', desc: 'text-amber-900' }
  return (
    <div
      role="status"
      className={`relative mb-6 flex flex-wrap items-center gap-x-5 gap-y-3 overflow-hidden rounded-lg border py-4 pl-6 pr-4 shadow-sm before:absolute before:inset-y-0 before:left-0 before:w-1.5 sm:pr-5 ${c.box}`}
    >
      <span className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-lg ${c.tile}`} aria-hidden="true">
        <span className={`absolute inset-0 rounded-lg opacity-60 motion-safe:animate-[ping_1.2s_ease-out_2_forwards] motion-reduce:hidden ${c.ring}`} />
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="relative"><path d={VERIFY_ICON} /></svg>
      </span>
      <div className="min-w-0 flex-1">
        <p className={`text-[17px] font-bold ${c.title}`}>{title}</p>
        <p className={`mt-0.5 text-[15px] ${c.desc}`}>{desc}</p>
      </div>
      <Link
        to={to}
        className={`inline-flex h-11 w-full shrink-0 items-center justify-center gap-1.5 rounded-lg bg-indigo-700 px-5 text-[15px] font-bold text-white shadow-sm hover:bg-indigo-800 sm:w-auto ${FOCUS}`}
      >
        {action}
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
      </Link>
    </div>
  )
}

/*
 * 화주 사무용 위쪽 띠 (3차 시안 화주틀 2번): 옅은 주황 · 빨강 판(모서리 12) + 왼쪽 20px 아이콘 + 제목 16px · 설명 15px + 40px 단추 하나
 * 색 막대 · 아이콘 상자 · 깜빡임 · 그림자 없음. 휴대폰(sm 미만)은 단추가 판 폭 전체. 인증 띠 · 일시 정지 띠(SuspensionBanner)가 같이 씀
 */
const BAND_TONE = {
  amber: { box: 'border-amber-200 bg-amber-50', icon: 'text-amber-700' },
  red: { box: 'border-red-200 bg-red-50', icon: 'text-red-700' },
}
export function OfficeBand({ tone, icon, title, desc, children }) {
  const t = BAND_TONE[tone] ?? BAND_TONE.amber
  return (
    <div role="status" className={`mb-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border py-3.5 pl-5 pr-4 ${t.box}`}>
      <div className="flex min-w-[220px] flex-1 items-start gap-3">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`mt-0.5 shrink-0 ${t.icon}`}><path d={icon} /></svg>
        <div className="min-w-0">
          <p className="text-[16px] font-bold leading-6 text-gray-900">{title}</p>
          <p className="mt-0.5 text-[15px] leading-[22px] text-gray-700">{desc}</p>
        </div>
      </div>
      {children}
    </div>
  )
}

/** 인증이 필요한 기능 자리에 폼 대신 보여주는 안내. skin="office": 사무용 판 + 자물쇠 선 아이콘(상자 없음) + 44px 주 버튼 */
export function VerifyRequired({ title, desc, to, skin = 'default' }) {
  if (skin === 'office') {
    return (
      <div className={`${CARD} px-5 py-10 text-center sm:px-8`}>
        <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mx-auto text-gray-600"><path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3" /></svg>
        <p className="mt-3 text-[18px] font-bold leading-7 text-gray-900">{title}</p>
        <p className="mx-auto mt-1 max-w-[560px] text-[15px] leading-6 text-gray-700">{desc}</p>
        <Link to={to} className={`${officeBtn('primary', 'lg')} mt-5`}>인증하러 가기</Link>
      </div>
    )
  }
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-6 py-10 text-center">
      <span className="mx-auto grid h-12 w-12 place-items-center rounded-lg bg-slate-100 text-slate-500" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3" /></svg>
      </span>
      <p className="mt-4 text-[17px] font-bold text-slate-900">{title}</p>
      <p className="mt-1 text-[15px] text-slate-600">{desc}</p>
      <Link to={to} className={`mt-5 inline-flex h-11 items-center rounded-lg bg-indigo-700 px-5 text-[15px] font-semibold text-white hover:bg-indigo-800 ${FOCUS}`}>인증하러 가기</Link>
    </div>
  )
}

/* ===================== 인증 진행 화면 (본인확인 앱처럼) =====================
 * 가운데 좁은 판 하나 + 한 화면에 질문 하나 + 큰 입력칸 + 아래 큰 버튼
 * 판 머리: [‹ 이전] 묶음 이름(h1) ······ 2 / 3   + 얇은 진행 막대
 * 포커스: 단계(step)가 바뀌면 새 화면 제목(h2)으로. 처음 열릴 때는 그대로
 *   - 판 안 입력칸이 autoFocus 로 이미 포커스를 가져갔으면 뺏지 않음
 *   - step 은 그대로인데 누른 버튼이 사라지는 동작(결과 열림 · 고쳐서 다시 신청 · 번호 바꾸기)은 focusTitle() 을 직접 부름
 *     판 안 부품은 useVerifyFocus(), 판 밖(페이지)은 ref.current.focusTitle()
 *   - focusOnMount: 페이지에서 무언가 한 뒤 판이 통째로 바뀔 때(승인 화면) 제목으로
 */
const VerifyFocusContext = createContext(() => {})
const useVerifyFocus = () => useContext(VerifyFocusContext)

const focusFirstTitle = (body) => {
  if (!body) return
  const a = document.activeElement
  if (a && a !== document.body && body.contains(a)) return
  body.querySelector('h2')?.focus({ preventScroll: true })
}

export function VerifyShell({ group, step, total, onBack, focusOnMount = false, skin = 'default', ref, children }) {
  const pct = total > 1 ? Math.round(((step + 1) / total) * 100) : 100
  const bodyRef = useRef(null)
  const prevStep = useRef(step)
  const [focusReq, setFocusReq] = useState(focusOnMount ? 1 : 0)
  const focusTitle = useCallback(() => setFocusReq((n) => n + 1), [])
  useImperativeHandle(ref, () => ({ focusTitle }), [focusTitle])

  useEffect(() => {
    if (prevStep.current === step) return
    prevStep.current = step
    focusFirstTitle(bodyRef.current)
  }, [step])
  useEffect(() => {
    if (focusReq > 0) focusFirstTitle(bodyRef.current)
  }, [focusReq])

  if (skin === 'office') {
    return (
      <OfficeShell group={group} step={step} total={total} onBack={onBack} pct={pct} bodyRef={bodyRef} focusTitle={focusTitle}>{children}</OfficeShell>
    )
  }
  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.06)]">
      <div className="flex h-14 items-center justify-between gap-3 px-3 sm:px-4">
        {onBack ? (
          <>
            <h1 className="sr-only">{group}</h1>
            <button type="button" onClick={onBack} className={`inline-flex h-10 items-center gap-1 rounded-lg px-2 text-[15px] font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 ${FOCUS}`}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
              이전
            </button>
          </>
        ) : (
          <h1 className="inline-flex items-center gap-2 px-2 text-[14px] font-semibold text-slate-500">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={VERIFY_ICON} /></svg>
            {group}
          </h1>
        )}
        {total > 1 && (
          <span className="px-2 text-[14px] font-semibold tabular-nums text-slate-500">
            <span className="sr-only">{`${total}단계 중 ${step + 1}단계`}</span>
            <span aria-hidden="true"><b className="text-indigo-700">{step + 1}</b> / {total}</span>
          </span>
        )}
      </div>
      {total > 1 && (
        <div className="h-1 bg-slate-100" aria-hidden="true">
          <div className="h-full rounded-r-full bg-indigo-600 transition-[width] duration-500 ease-out motion-reduce:transition-none" style={{ width: `${pct}%` }} />
        </div>
      )}
      <VerifyFocusContext.Provider value={focusTitle}>
        <div ref={bodyRef} key={step} className="wizard-in px-6 pb-7 pt-8 sm:px-10 sm:pb-9 sm:pt-10">{children}</div>
      </VerifyFocusContext.Provider>
    </section>
  )
}

/*
 * 사무용 판 (skin="office"): CARD + 머리(묶음 이름 16px · 단계 14px gray-600) + 얇은 진행 막대(200ms) + 몸통(단계가 바뀌면 4px 올라옴 200ms)
 * 포커스 · h1/h2 자리 · key={step} 은 기본 판과 같음. 움직임 줄이기면 모두 멈춤
 */
function OfficeShell({ group, step, total, onBack, pct, bodyRef, focusTitle, children }) {
  return (
    <section className={`overflow-hidden ${CARD}`}>
      <div className="flex min-h-14 items-center justify-between gap-3 px-3 sm:px-4">
        {onBack ? (
          <>
            <h1 className="sr-only">{group}</h1>
            <button type="button" onClick={onBack} className={`inline-flex min-h-10 min-w-10 items-center gap-1 rounded-lg py-1 pl-1.5 pr-3 text-[15px] font-semibold text-gray-700 hover:bg-gray-50 hover:text-gray-900 ${EASE_COLOR} ${FOCUS}`}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
              이전
            </button>
          </>
        ) : (
          <h1 className="inline-flex items-center gap-2 px-2 text-[16px] font-bold leading-6 text-gray-900">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-gray-600"><path d={VERIFY_ICON} /></svg>
            {group}
          </h1>
        )}
        {total > 1 && (
          <span className="px-2 text-[14px] font-semibold tabular-nums text-gray-600">
            <span className="sr-only">{`${total}단계 중 ${step + 1}단계`}</span>
            <span aria-hidden="true"><b className="text-indigo-700">{step + 1}</b> / {total}</span>
          </span>
        )}
      </div>
      {total > 1 && (
        <div className="h-1 bg-gray-100" aria-hidden="true">
          <div className="h-full bg-indigo-700 transition-[width] duration-(--co-d2) ease-(--co-eo) motion-reduce:transition-none" style={{ width: `${pct}%` }} />
        </div>
      )}
      <SkinContext.Provider value="office">
        <VerifyFocusContext.Provider value={focusTitle}>
          <div ref={bodyRef} key={step} className="px-5 pb-6 pt-6 motion-safe:animate-[co-swap_var(--co-d2)_var(--co-eo)_both] sm:px-8 sm:pb-8 sm:pt-7">{children}</div>
        </VerifyFocusContext.Provider>
      </SkinContext.Provider>
    </section>
  )
}

// 사무용 글자 단추 (번호 바꾸기 · 다시 받기 · 채우기): 높이 40px, 잠기면 gray-600
const OFFICE_TEXT_BTN = `inline-flex min-h-10 items-center rounded-md px-2 text-[15px] font-semibold disabled:cursor-not-allowed disabled:text-gray-600 disabled:no-underline ${EASE_COLOR} ${FOCUS}`

/** 화면 질문: 큰 제목(줄바꿈 \n 허용) + 설명 */
export function Headline({ title, desc }) {
  const office = useOffice()
  if (office) {
    return (
      <div className="mb-6">
        <h2 tabIndex={-1} className={`whitespace-pre-line rounded-md text-[22px] font-bold leading-8 text-gray-900 ${FOCUS}`}>{title}</h2>
        {desc && <p className="mt-2 text-[15px] leading-6 text-gray-700">{desc}</p>}
      </div>
    )
  }
  return (
    <div className="mb-8">
      <h2 tabIndex={-1} className="whitespace-pre-line text-[24px] font-bold leading-[1.35] tracking-[-0.02em] text-slate-900 outline-none sm:text-[26px]">{title}</h2>
      {desc && <p className="mt-2.5 text-[15px] leading-relaxed text-slate-600">{desc}</p>}
    </div>
  )
}

/** 판 맨 아래 큰 버튼 (가득 찬 폭, 56px). to 를 주면 같은 모양의 <Link> (승인 화면의 다음 화면 이동) */
export function PrimaryAction({ to, children, className = '', ...props }) {
  const office = useOffice()
  if (office) return <OfficePrimary to={to} className={className} {...props}>{children}</OfficePrimary>
  const cls = `mt-8 h-14 w-full text-[17px] font-bold ${className}`
  if (to) return <Link to={to} className={`${buttonClass('primary', 'lg')} ${cls}`} {...props}>{children}</Link>
  return <Button size="lg" className={cls} {...props}>{children}</Button>
}

/** 사무용 주 버튼: 44px · 판 폭 전체. busy 는 공통 Button 과 같음 (aria-busy + 누름 막기) · 잠기면 회색 */
const OFFICE_PRIMARY = `${officeBtn('primary', 'lg')} w-full disabled:cursor-not-allowed disabled:border-gray-200 disabled:bg-gray-100 disabled:text-gray-600 disabled:shadow-none`
function OfficePrimary({ to, busy = false, onClick, className = '', children, ...props }) {
  const cls = `${OFFICE_PRIMARY} ${className || 'mt-6'}`
  if (to) return <Link to={to} className={cls} {...props}>{children}</Link>
  return (
    <button className={cls} aria-busy={busy || undefined} aria-disabled={busy || undefined} onClick={busy ? (e) => e.preventDefault() : onClick} {...props}>
      {children}
    </button>
  )
}

/**
 * 밑줄형 큰 입력칸 (본인확인 앱 모양)
 * 라벨은 htmlFor, 도움말은 aria-describedby 로 안쪽 입력칸(LineInput 하나)에 자동 연결. 입력칸에 id 가 있으면 그대로 씀
 * required: 라벨 뒤 별표(보이기만). "꼭 넣어야 함"은 입력칸의 required 속성이 전달
 */
export function LineField({ label, hint, required = false, children }) {
  const uid = useId()
  const id = children.props.id ?? `line-${uid}`
  const hintId = hint ? `${id}-hint` : undefined
  const office = useOffice()
  if (office) {
    return (
      <div>
        <label htmlFor={id} className="block text-[15px] font-semibold leading-6 text-gray-900">
          {label}{required && <> <span className="text-rose-700" aria-hidden="true">*</span></>}
        </label>
        {cloneElement(children, { id, 'aria-describedby': hintId })}
        {hint && <span id={hintId} className="mt-1.5 block text-[15px] leading-6 text-gray-700">{hint}</span>}
      </div>
    )
  }
  return (
    <div>
      <label htmlFor={id} className="block text-[14px] font-semibold text-slate-500">
        {label}{required && <> <span className="text-rose-500" aria-hidden="true">*</span></>}
      </label>
      {cloneElement(children, { id, 'aria-describedby': hintId })}
      {hint && <span id={hintId} className="mt-1.5 block text-[13px] text-slate-600">{hint}</span>}
    </div>
  )
}
const LINE_INPUT = 'mt-1 block h-14 w-full border-0 border-b-2 border-slate-300 bg-transparent px-0.5 text-[20px] font-semibold tabular-nums text-slate-900 outline-none transition-colors placeholder:font-normal placeholder:text-slate-400 focus:border-indigo-600 disabled:text-slate-500 motion-reduce:transition-none'
// 사무용: 테두리 칸 44px (내 정보 · 운송 요청과 같은 높이). 테두리 gray-500(3:1 이상) · 읽기 전용은 옅은 회색 바탕
const OFFICE_INPUT = `mt-1.5 block h-11 w-full rounded-lg border border-gray-500 bg-white px-3.5 text-[16px] tabular-nums text-gray-900 outline-none placeholder:text-gray-600 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600 read-only:border-gray-300 read-only:bg-gray-50 read-only:text-gray-700 ${EASE_COLOR}`
export const LineInput = ({ className = '', ...props }) => {
  const office = useOffice()
  return <input className={office ? `${OFFICE_INPUT} ${className}` : `${LINE_INPUT} ${className}`} {...props} />
}

/** 인증번호 6칸: 실제 입력은 투명한 input 하나, 보이는 건 칸 6개 */
function OtpBoxes({ value, onChange, disabled }) {
  const ref = useRef(null)
  const [focused, setFocused] = useState(false)
  const office = useOffice()
  useEffect(() => { ref.current?.focus() }, [])
  return (
    <div className="relative" onClick={() => ref.current?.focus()}>
      <div className="grid grid-cols-6 gap-2 sm:gap-2.5" aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => {
          const ch = value[i]
          const active = focused && (i === value.length || (i === 5 && value.length === 6))
          if (office) {
            return (
              <span key={i} className={`grid h-12 place-items-center rounded-lg border bg-white text-[22px] font-bold tabular-nums text-gray-900 sm:h-14 ${EASE_COLOR} ${active ? 'border-indigo-600 ring-2 ring-indigo-600' : ch ? 'border-gray-700' : 'border-gray-500'}`}>
                {ch ?? (active ? <span className="h-6 w-0.5 animate-pulse bg-indigo-700 motion-reduce:animate-none" /> : '')}
              </span>
            )
          }
          return (
            <span key={i} className={`grid h-14 place-items-center rounded-lg border-2 text-[24px] font-bold tabular-nums transition-colors motion-reduce:transition-none sm:h-16 ${active ? 'border-indigo-600 bg-indigo-50/40' : ch ? 'border-slate-400 bg-white' : 'border-slate-200 bg-slate-50'}`}>
              {ch ?? (active ? <span className="h-6 w-0.5 animate-pulse bg-indigo-600 motion-reduce:animate-none" /> : '')}
            </span>
          )
        })}
      </div>
      <input
        ref={ref}
        aria-label="인증번호 6자리"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        inputMode="numeric"
        autoComplete="one-time-code"
        disabled={disabled}
        className="absolute inset-0 h-full w-full cursor-text opacity-0"
      />
    </div>
  )
}

const mmss = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`

/**
 * 가상 휴대폰 본인인증 — 화면 두 개: ① 번호 입력 → [인증번호 받기] ② 6칸 입력 + 남은 시간 → [확인]
 * phone 은 부모가 들고 있음 (시연용 예시 채우기 버튼이 번호도 바꾸기 때문)
 * name: 가입 이름 (안내 문구에 보여 줌), onNext: 이미 인증한 계정이 다음으로 갈 때
 */
export function PhoneVerify({ verified, phone, name, onPhoneChange, onVerified, onNext, nextLabel = '다음' }) {
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(null) // { demoCode, expiresInSeconds, to: 보낸 번호 }
  const [left, setLeft] = useState(0) // 남은 초
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const focusTitle = useVerifyFocus()
  const office = useOffice()

  // 보낸 뒤 번호가 바뀌면(시연용 예시 채우기 등) 보냄 상태 · 입력한 코드를 비우고 ① 번호 입력으로
  // 그대로 두면 새 번호 + 옛 번호로 받은 코드로 확인해서 항상 실패함
  if (sent && sent.to !== phone) {
    setSent(null)
    setCode('')
    setError('')
  }

  // 남은 시간 1초씩 줄이기
  useEffect(() => {
    if (!sent) return
    const t = setInterval(() => setLeft((n) => (n > 0 ? n - 1 : 0)), 1000)
    return () => clearInterval(t)
  }, [sent])

  if (verified && office) {
    // 사무용: 초록 판 대신 체크 + 한 줄
    return (
      <>
        <Headline title={'본인인증을 마쳤어요'} desc={phone ? `${phone} 번호로 확인했어요.` : null} />
        <p className="flex items-center gap-2 text-[15px] font-semibold leading-6 text-gray-800">
          <span className="shrink-0 text-green-700"><CheckIcon size={18} /></span>
          휴대폰 명의자와 가입 이름이 같아요
        </p>
        {onNext && <PrimaryAction type="button" onClick={onNext}>{nextLabel}</PrimaryAction>}
      </>
    )
  }
  if (verified) {
    return (
      <>
        <Headline title={'본인인증을 마쳤어요'} desc={phone ? `${phone} 번호로 확인했어요.` : null} />
        <div className="flex items-center gap-3 rounded-lg bg-emerald-50 px-4 py-4 text-[15px] font-semibold text-emerald-800">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-600 text-white" aria-hidden="true"><CheckIcon size={16} /></span>
          휴대폰 명의자와 가입 이름이 같아요
        </div>
        {onNext && <PrimaryAction type="button" onClick={onNext}>{nextLabel}</PrimaryAction>}
      </>
    )
  }

  const onRequest = async () => {
    setError('')
    setBusy(true)
    try {
      const res = await requestPhoneCode(phone)
      setSent({ ...res.data, to: phone })
      setLeft(res.data?.expiresInSeconds ?? 180)
      setCode('')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const onConfirm = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const res = await confirmPhoneCode(phone, code)
      await onVerified(res.data)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  // ② 인증번호 입력
  if (sent) {
    const expired = left <= 0
    // 서버가 60초 안 재요청을 막음 (S2) → 그동안 버튼을 잠그고 남은 초 표시
    const resendLeft = Math.max(0, (sent.resendAfterSeconds ?? 0) - ((sent.expiresInSeconds ?? 180) - left))
    if (office) {
      return (
        <form onSubmit={onConfirm}>
          <Headline title={'문자로 받은\n인증번호 6자리를 입력해 주세요'} desc={<><b className="font-semibold tabular-nums text-gray-900">{phone}</b> 번호로 보냈어요.</>} />
          <OtpBoxes value={code} onChange={setCode} disabled={busy} />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 text-[14px] leading-5">
            <span className={`tabular-nums ${expired ? 'font-semibold text-rose-700' : 'text-gray-600'}`}>
              {expired ? '시간이 지났어요. 다시 받아 주세요.' : <>남은 시간 <b className="font-semibold text-indigo-700">{mmss(left)}</b></>}
            </span>
            <span className="-mr-2 flex items-center gap-1">
              <button type="button" onClick={() => { setSent(null); setError(''); focusTitle() }} className={`${OFFICE_TEXT_BTN} text-gray-700 hover:bg-gray-50 hover:text-gray-900`}>번호 바꾸기</button>
              <button type="button" onClick={onRequest} disabled={busy || resendLeft > 0} className={`${OFFICE_TEXT_BTN} text-indigo-700 underline underline-offset-4 hover:bg-indigo-50 hover:text-indigo-900`}>{resendLeft > 0 ? <>다시 받기 <span className="ml-1 tabular-nums">({resendLeft}초)</span></> : '다시 받기'}</button>
            </span>
          </div>
          {/* 시연용: 실제 문자 대신 화면에 표시. 판 안에 또 상자를 두지 않고 위 선 하나로 나눈 줄 */}
          <p className="mt-3 flex flex-wrap items-center gap-x-2 border-t border-gray-100 pt-2 text-[15px] leading-6 text-gray-700">
            <span className="rounded bg-gray-100 px-1.5 text-[14px] font-semibold leading-5 text-gray-700">시연용</span>
            인증번호 <b className="font-bold tabular-nums tracking-[0.2em] text-gray-900">{sent.demoCode}</b>
            <button type="button" onClick={() => setCode(String(sent.demoCode))} className={`-mr-2 ml-auto ${OFFICE_TEXT_BTN} px-3 text-indigo-700 hover:bg-indigo-50 hover:text-indigo-900`}>채우기</button>
          </p>
          <div className="mt-4"><Alert>{error}</Alert></div>
          <PrimaryAction type="submit" className="mt-4" disabled={busy || code.length !== 6 || expired}>{busy ? '확인 중…' : '확인'}</PrimaryAction>
        </form>
      )
    }
    return (
      <form onSubmit={onConfirm}>
        <Headline title={'문자로 받은\n인증번호 6자리를 입력해 주세요'} desc={<><b className="font-semibold tabular-nums text-slate-800">{phone}</b> 번호로 보냈어요.</>} />
        <OtpBoxes value={code} onChange={setCode} disabled={busy} />
        <div className="mt-3 flex items-center justify-between text-[14px]">
          <span className={`tabular-nums ${expired ? 'font-semibold text-rose-600' : 'text-slate-500'}`}>
            {expired ? '시간이 지났어요. 다시 받아 주세요.' : <>남은 시간 <b className="font-semibold text-indigo-700">{mmss(left)}</b></>}
          </span>
          <span className="flex items-center gap-3">
            <button type="button" onClick={() => { setSent(null); setError(''); focusTitle() }} className={`rounded font-semibold text-slate-500 hover:text-slate-900 ${FOCUS}`}>번호 바꾸기</button>
            <button type="button" onClick={onRequest} disabled={busy || resendLeft > 0} className={`rounded font-semibold text-indigo-700 underline underline-offset-4 hover:text-indigo-900 disabled:text-slate-400 disabled:no-underline ${FOCUS}`}>{resendLeft > 0 ? <>다시 받기 <span className="tabular-nums">({resendLeft}초)</span></> : '다시 받기'}</button>
          </span>
        </div>
        {/* 시연용: 실제 문자 대신 화면에 표시 */}
        <p className="mt-5 flex items-center gap-2 rounded-lg border border-dashed border-slate-300 px-4 py-3 text-[14px] text-slate-600">
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[12px] font-semibold text-slate-600">시연용</span>
          인증번호 <b className="font-bold tabular-nums tracking-[0.2em] text-slate-900">{sent.demoCode}</b>
          <button type="button" onClick={() => setCode(String(sent.demoCode))} className={`ml-auto rounded text-[13px] font-semibold text-indigo-700 hover:underline ${FOCUS}`}>채우기</button>
        </p>
        <div className="mt-4"><Alert>{error}</Alert></div>
        <PrimaryAction type="submit" className="mt-4" disabled={busy || code.length !== 6 || expired}>{busy ? '확인 중…' : '확인'}</PrimaryAction>
      </form>
    )
  }

  // ① 번호 입력
  return (
    <>
      <Headline title={'본인 확인을 위해\n휴대폰 번호를 입력해 주세요'} desc={`휴대폰 명의자 이름이 가입한 이름${name ? `(${name})` : ''}과 같아야 해요.`} />
      <LineField label="휴대폰 번호">
        <LineInput id="verify-phone" value={phone} onChange={(e) => onPhoneChange(phoneFormat(e.target.value))} placeholder="010-0000-0000" inputMode="numeric" autoComplete="tel" autoFocus />
      </LineField>
      <div className="mt-4"><Alert>{error}</Alert></div>
      <PrimaryAction type="button" className="mt-4" onClick={onRequest} disabled={busy || phone.replace(/\D/g, '').length < 10}>
        {busy ? '보내는 중…' : '인증번호 받기'}
      </PrimaryAction>
    </>
  )
}

/** 결과 화면: 큰 표시 + 항목별 통과 · 실패 (checks: [{ item, label, passed, message }]) */
export function ResultView({ result, children }) {
  const ok = result.status === 'APPROVED'
  const office = useOffice()
  if (office) {
    // 사무용: 큰 동그라미 대신 작은 아이콘 + 제목. 항목은 판 안에 선으로만 나눔 (판 속 판 없음)
    return (
      <div aria-live="polite">
        <OfficeResultHead ok={ok} title={ok ? '인증이 승인됐어요' : '인증이 거절됐어요'} desc={ok ? '이제 모든 기능을 쓸 수 있어요.' : '아래 빨간 항목을 확인해 주세요.'} />
        <ul className="mt-5 divide-y divide-gray-100 border-y border-gray-100">
          {result.checks.map((c) => (
            <li key={c.item} className="flex items-start gap-3 py-3.5 text-[15px] leading-6">
              <span className={`mt-[3px] shrink-0 ${c.passed ? 'text-green-700' : 'text-rose-700'}`} aria-hidden="true">
                {c.passed ? <CheckIcon size={18} /> : <XIcon size={18} />}
              </span>
              <span className="min-w-0">
                <span className="sr-only">{c.passed ? '통과: ' : '실패: '}</span>
                <b className="font-semibold text-gray-900">{c.label}</b>
                <span className={`block ${c.passed ? 'text-gray-700' : 'font-semibold text-rose-700'}`}>{c.message}</span>
              </span>
            </li>
          ))}
        </ul>
        {children}
      </div>
    )
  }
  return (
    <div aria-live="polite">
      <div className="flex flex-col items-center text-center">
        <span className={`grid h-16 w-16 place-items-center rounded-full ${ok ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-600'}`} aria-hidden="true">
          {ok ? <CheckIcon size={30} /> : <XIcon size={28} />}
        </span>
        <h2 tabIndex={-1} className="mt-5 text-[24px] font-bold tracking-[-0.02em] text-slate-900 outline-none">{ok ? '인증이 승인됐어요' : '인증이 거절됐어요'}</h2>
        <p className="mt-2 text-[15px] text-slate-600">{ok ? '이제 모든 기능을 쓸 수 있어요.' : '아래 빨간 항목을 확인해 주세요.'}</p>
      </div>
      <ul className="mt-7 divide-y divide-slate-100 rounded-lg border border-slate-200">
        {result.checks.map((c) => (
          <li key={c.item} className="flex items-start gap-3 px-4 py-3.5 text-[15px]">
            <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-white ${c.passed ? 'bg-emerald-600' : 'bg-rose-600'}`} aria-hidden="true">
              {c.passed ? <CheckIcon size={12} /> : <XIcon />}
            </span>
            <span className="min-w-0">
              <span className="sr-only">{c.passed ? '통과: ' : '실패: '}</span>
              <b className="font-semibold text-slate-900">{c.label}</b>
              <span className={`block text-[14px] ${c.passed ? 'text-slate-600' : 'font-semibold text-rose-700'}`}>{c.message}</span>
            </span>
          </li>
        ))}
      </ul>
      {children}
    </div>
  )
}

/** 사무용 결과 · 승인 머리: 20px 아이콘(초록 체크 · 빨강 X) + 제목 22px(포커스 자리 h2) + 설명 */
function OfficeResultHead({ ok, title, desc }) {
  return (
    <div className="flex items-start gap-3">
      <span className={`mt-1.5 shrink-0 ${ok ? 'text-green-700' : 'text-rose-700'}`} aria-hidden="true">{ok ? <CheckIcon size={20} /> : <XIcon size={20} />}</span>
      <div className="min-w-0">
        <h2 tabIndex={-1} className={`rounded-md text-[22px] font-bold leading-8 text-gray-900 ${FOCUS}`}>{title}</h2>
        {desc && <p className="mt-1 text-[15px] leading-6 text-gray-700">{desc}</p>}
      </div>
    </div>
  )
}

/** 승인 완료 화면 (인증을 이미 마친 계정이 다시 들어왔을 때) */
export function ApprovedView({ title, rows, action }) {
  const office = useOffice()
  if (office) {
    return (
      <div>
        <OfficeResultHead ok title={title} />
        <dl className="mt-5 divide-y divide-gray-100 border-y border-gray-100">
          {rows.filter(([, v]) => v != null).map(([k, v]) => (
            <div key={k} className="grid grid-cols-[96px_minmax(0,1fr)] gap-3 py-3 text-[15px] leading-6">
              <dt className="text-gray-600">{k}</dt>
              <dd className="break-words font-semibold tabular-nums text-gray-900">{v}</dd>
            </div>
          ))}
        </dl>
        {action}
      </div>
    )
  }
  return (
    <div>
      <div className="flex flex-col items-center text-center">
        <span className="grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-emerald-700" aria-hidden="true"><CheckIcon size={30} /></span>
        <h2 tabIndex={-1} className="mt-5 text-[24px] font-bold tracking-[-0.02em] text-slate-900 outline-none">{title}</h2>
      </div>
      <dl className="mt-7 divide-y divide-slate-100 rounded-lg border border-slate-200">
        {rows.filter(([, v]) => v != null).map(([k, v]) => (
          <div key={k} className="grid grid-cols-[110px_minmax(0,1fr)] gap-3 px-4 py-3.5 text-[15px]">
            <dt className="text-slate-500">{k}</dt>
            <dd className="break-words font-semibold text-slate-900">{v}</dd>
          </div>
        ))}
      </dl>
      {action}
    </div>
  )
}

/** 시연용 예시 채우기 (판단은 서버가 하므로 번호를 프론트에 둬도 괜찮음 — 로드맵 7장). 인증 판 아래에 작게 */
export function DemoFill({ examples, onFill, skin = 'default' }) {
  if (skin === 'office') {
    // 사무용: 점선 판(시연용 표시) · 머리 44px · 예시 버튼 40px (긴 이름은 줄바꿈)
    return (
      <details className="group mt-4 rounded-xl border border-dashed border-gray-300 bg-white">
        <summary className={`flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-5 py-2 text-[15px] font-semibold text-gray-700 hover:text-gray-900 [&::-webkit-details-marker]:hidden ${EASE_COLOR} ${FOCUS}`}>
          <span className="flex items-center gap-2"><span className="rounded border border-gray-200 bg-gray-50 px-1.5 text-[14px] leading-5 text-gray-700">시연용</span>예시 번호 채우기</span>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 transition-transform duration-(--co-d2) ease-(--co-eo) group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
        </summary>
        <div className="border-t border-dashed border-gray-200 px-5 py-4">
          <p className="text-[15px] leading-6 text-gray-700">가상 기관 데이터의 번호를 채워요. 가입한 이름이 예시 이름과 같아야 통과해요.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {examples.map((ex) => (
              <button key={ex.key} type="button" onClick={() => onFill(ex)}
                className={`inline-flex min-h-10 items-center rounded-lg border bg-white px-3.5 py-2 text-left text-[15px] font-semibold leading-5 ${ex.fail ? 'border-red-300 text-red-700 hover:bg-red-50' : 'border-gray-300 text-gray-800 hover:bg-gray-50'} ${EASE_COLOR} ${FOCUS}`}>
                {ex.title}
              </button>
            ))}
          </div>
        </div>
      </details>
    )
  }
  return (
    <details className="group mt-4 rounded-lg border border-dashed border-slate-300 bg-white/60">
      <summary className={`flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-3 text-[14px] font-semibold text-slate-600 hover:text-slate-800 ${FOCUS}`}>
        <span className="flex items-center gap-2"><span className="rounded bg-slate-100 px-1.5 py-0.5 text-[12px] text-slate-600">시연용</span>예시 번호 채우기</span>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      </summary>
      <div className="border-t border-dashed border-slate-200 px-5 py-4">
        <p className="text-[13px] text-slate-600">가상 기관 데이터의 번호를 채워요. 가입한 이름이 예시 이름과 같아야 통과해요.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {examples.map((ex) => (
            <button key={ex.key} type="button" onClick={() => onFill(ex)}
              className={`rounded-md border px-3 py-2 text-[13px] font-semibold ${ex.fail ? 'border-rose-200 text-rose-700 hover:bg-rose-50' : 'border-slate-300 text-slate-800 hover:bg-slate-50'} ${FOCUS}`}>
              {ex.title}
            </button>
          ))}
        </div>
      </div>
    </details>
  )
}

function CheckIcon({ size = 14 }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l4 4 10-10" /></svg>
}
function XIcon({ size = 12 }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
}
