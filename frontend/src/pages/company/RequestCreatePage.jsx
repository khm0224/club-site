import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { createRequest, estimateFee } from '../../api/requestApi'
import { errorMessage } from '../../api/axios'
import { Alert, AppTitle, Button, Dropdown, Field, FOCUS, Input, Loading, Segment, Sheet, Textarea } from '../../components/common/ui'
import { useRadioKeys } from '../../components/common/useRadioKeys'
import { VerifyRequired } from '../../components/verification/VerifyParts'
import { useLayoutMe } from '../../components/verification/useLayoutMe'
import { CARGO_TYPES, TONNAGES, VEHICLE_TYPES, orNull, phoneFormat, won } from '../../utils/format'
import { loadRecentAddresses, saveRecentAddresses } from '../../utils/recentAddress'

// 운송 요청 등록 — 입력이 바뀔 때마다 서버에 예상 요금을 물어봅니다(요금은 서버가 계산).
// 화면: 질문형 3단계(어디서 어디로 / 무엇을 어떤 차로 / 언제) + 오른쪽 고정 예상 운송비 (design.md 4.4)
// P0: ver18 칸 이름으로만 맞춤. 주소 검색 · 화물 상세 · 결제 방식 · 1-5 확인 등 새 양식은 P2-1 이 다시 만듦
const EMPTY = {
  pickupAddress: '', deliveryAddress: '', deliveryContactName: '', deliveryContactPhone: '',
  cargoType: CARGO_TYPES[0].value, cargoWeightKg: '', requiredVehicleType: '', requiredTonnage: '1',
  distanceKm: '', pickupAt: '', deliveryDueAt: '', notes: '',
}
// 휴대폰 번호 11자리 (010-0000-0000) — 백엔드 ShipmentCreateRequest 와 같은 규칙
const PHONE_RE = /^01\d-\d{4}-\d{4}$/
const VEHICLE_OPTIONS = [{ value: '', label: '무관' }, ...VEHICLE_TYPES]
const FEE_ROWS = [['기본 요금', 'baseFee'], ['거리 요금', 'distanceFee'], ['톤수 요금', 'tonnageFee'], ['차종 추가', 'vehicleFee'], ['화물 추가', 'cargoFee']]
const FEE_FAIL = '요금을 계산하지 못했어요.'

// 서버 문구 → 칸 (화면 순서대로. 단어가 여러 개 들어 있으면 위쪽 칸이 먼저). 단어는 글자 또는 정규식
const hasWord = (msg, word) => (typeof word === 'string' ? msg.includes(word) : word.test(msg))
const SERVER_FIELD = [
  ['pickupAddress', '상차지'],
  ['deliveryAddress', '하차지'],
  ['distanceKm', /거리(?!\s*요금)/], // "거리 요금"(요금 항목 이름)과는 헷갈리지 않게
  ['deliveryContactPhone', '받는 분 연락처'],
  ['cargoType', '품목'],
  ['cargoWeightKg', '화물 무게'],
  ['requiredTonnage', '톤수'],
  ['pickupAt', '상차 희망'],
  ['notes', '요청 사항'],
]

// datetime-local 값 형식(YYYY-MM-DDTHH:mm, 이 기기 시각). 같은 형식끼리는 글자 비교로 앞뒤를 알 수 있음
const localNow = () => {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

// 칸 이름 → 포커스할 요소 (화물 종류는 드롭다운 버튼, 톤수는 고른 버튼이라 name 이 없음)
const fieldEl = (formEl, name) =>
  name === 'cargoType' ? formEl.querySelector('#cargo-type')
    : name === 'requiredTonnage' ? formEl.querySelector('[aria-labelledby="tonnage-label"] [aria-checked="true"]')
      : formEl.elements.namedItem(name)

// 사이드바 "운송 요청하기"를 다시 누르거나 "다시 요청"으로 들어올 때마다 폼을 새로 시작 (이전 입력 · 불러온 값이 남지 않게)
export default function RequestCreatePage() {
  const location = useLocation()
  return <RequestCreateForm key={location.key} />
}

function RequestCreateForm() {
  const location = useLocation()
  const copied = location.state?.copy ?? null // 요청 상세의 "같은 조건으로 다시 요청"에서 넘어온 값
  const [form, setForm] = useState(() => (copied ? fromCopy(copied) : EMPTY))
  const [recent] = useState(loadRecentAddresses)
  const [openedAt] = useState(localNow) // 날짜 칸 min (고르는 창 안내용, 실제 검사는 제출 때 지금 시각으로)
  const [fee, setFee] = useState(null)
  const [feeBusy, setFeeBusy] = useState(false)
  const [feeFailed, setFeeFailed] = useState(false)
  const [fieldErrors, setFieldErrors] = useState({}) // 칸 오류 → 칸 아래 한 줄 (design.md 3.5)
  const [error, setError] = useState('') // 칸을 알 수 없는 서버 오류 → 위 Alert
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()
  const { me } = useLayoutMe()

  const onChange = (e) => {
    const { name, value } = e.target
    // 받는 분 연락처는 010-1111-1111 형식으로 자동 변환
    setForm((f) => ({ ...f, [name]: name === 'deliveryContactPhone' ? phoneFormat(value) : value }))
    setFieldErrors((prev) => {
      if (!prev[name] && !(name === 'pickupAt' && prev.deliveryDueAt)) return prev
      const next = { ...prev }
      delete next[name]
      if (name === 'pickupAt') delete next.deliveryDueAt // 도착 기한 앞뒤 검사는 상차 시각에 따라 바뀜
      return next
    })
  }
  // 버튼형 선택(드롭다운·선택 버튼)도 같은 onChange 로 보낸다
  const pick = (name) => (value) => onChange({ target: { name, value } })
  const tonKeys = useRadioKeys({ values: TONNAGES, value: form.requiredTonnage, onChange: pick('requiredTonnage') })

  // 요금 미리보기 (입력 멈추고 0.4초 뒤 호출). 입력이 다시 바뀌면 앞 요청의 응답은 버림(늦게 와도 덮어쓰지 않게)
  useEffect(() => {
    let alive = true
    const t = setTimeout(async () => {
      setFeeBusy(true) // 계산 중: 이전 금액은 그대로 두고 aria-busy 만
      try {
        const res = await estimateFee({
          distanceKm: orNull(form.distanceKm),
          requiredTonnage: orNull(form.requiredTonnage),
          requiredVehicleType: orNull(form.requiredVehicleType),
          cargoTemperature: 'AMBIENT', // 온도 · 파손 주의 입력은 P2-1
          fragile: false,
        })
        if (!alive) return
        setFee(res.data)
        setFeeFailed(false)
      } catch {
        if (!alive) return
        setFee(null) // 틀릴 수 있는 이전 금액은 남기지 않음
        setFeeFailed(true)
      } finally {
        if (alive) setFeeBusy(false)
      }
    }, 400)
    return () => {
      alive = false
      clearTimeout(t)
    }
  }, [form.distanceKm, form.requiredTonnage, form.requiredVehicleType])

  // 화면 순서대로 검사 (객체 순서 = 칸 순서 → 첫 칸에 포커스). 문구는 백엔드 DTO 문구와 같게
  const validate = () => {
    const errs = {}
    if (!form.pickupAddress.trim()) errs.pickupAddress = '상차지 주소를 입력해 주세요.'
    if (!form.deliveryAddress.trim()) errs.deliveryAddress = '하차지 주소를 입력해 주세요.'
    if (form.distanceKm !== '' && !(Number(form.distanceKm) >= 0)) errs.distanceKm = '거리를 확인해 주세요.'
    if (form.deliveryContactPhone && !PHONE_RE.test(form.deliveryContactPhone)) errs.deliveryContactPhone = '받는 분 연락처는 010-1234-5678 형식(11자리)으로 입력해 주세요.'
    if (!form.cargoType) errs.cargoType = '품목을 선택해 주세요.'
    if (form.cargoWeightKg !== '') {
      const w = Number(form.cargoWeightKg)
      if (!(w >= 0.1)) errs.cargoWeightKg = '화물 무게를 확인해 주세요.'
      else if (w > 25000) errs.cargoWeightKg = '화물 무게는 25,000kg 이하만 가능합니다.'
    }
    // 여기부터 프론트만의 검사 (지난 시각 · 도착 기한 역전)
    if (!form.pickupAt) errs.pickupAt = '상차 희망 시각을 입력해 주세요.'
    else if (form.pickupAt < localNow()) errs.pickupAt = '상차 희망 시각이 이미 지났어요.'
    if (form.deliveryDueAt && form.pickupAt && form.deliveryDueAt < form.pickupAt) errs.deliveryDueAt = '도착 기한은 상차 희망 시각 뒤로 잡아 주세요.'
    return errs
  }

  // 오류 문구를 칸에 붙인 뒤(aria-describedby 연결까지 끝난 다음) 첫 칸에 포커스
  const showFieldErrors = (formEl, errs) => {
    flushSync(() => setFieldErrors(errs))
    const first = Object.keys(errs)[0]
    if (first) fieldEl(formEl, first)?.focus()
  }

  const onSubmit = async (e) => {
    e.preventDefault()
    if (loading) return
    const formEl = e.currentTarget
    setError('')
    const errs = validate()
    if (Object.keys(errs).length) return showFieldErrors(formEl, errs)
    setFieldErrors({}) // 지난번 서버 오류가 붙인 칸 문구는 지움 (이번 응답이 다른 오류면 남아 있지 않게)

    setLoading(true)
    try {
      const body = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, orNull(v)]))
      const res = await createRequest(body)
      saveRecentAddresses(form.pickupAddress, form.deliveryAddress)
      navigate(`/company/requests/${res.data.shipmentId}`, { replace: true })
    } catch (err) {
      const msg = errorMessage(err)
      // 서버는 칸 이름 없이 문구만 보냄 → 문구 속 단어로 칸을 찾고, 못 찾으면 Alert
      const field = SERVER_FIELD.find(([name, word]) => hasWord(msg, word) && fieldEl(formEl, name))?.[0]
      if (field) showFieldErrors(formEl, { [field]: msg })
      else setError(msg)
    } finally {
      setLoading(false)
    }
  }

  // 미인증이면 폼 대신 안내 (서버도 403). me 를 못 불러왔으면(null) 폼을 보여주고 서버 응답에 맡김
  if (me === undefined) return <Loading />
  if (me && me.verificationStatus !== 'APPROVED') {
    return (
      <>
        <AppTitle title="운송 요청" />
        <VerifyRequired
          title="인증을 완료해야 운송 요청을 등록할 수 있어요"
          desc={me.company ? '본인인증과 사업자 인증을 마쳐 주세요.' : '본인인증만 마치면 바로 등록할 수 있어요.'}
          to="/company/verify"
        />
      </>
    )
  }

  const errs = fieldErrors
  const total = fee ? won(fee.total) : '-'
  // 화면 낭독기용 한 줄 (PC 판은 lg 미만에서 숨겨지므로 따로 늘 그려 둠). 계산 중엔 바꾸지 않음
  const feeAnnounce = feeFailed ? FEE_FAIL : fee ? `예상 운송비 ${total}` : ''

  return (
    <>
      <AppTitle title="운송 요청" desc="등록하면 조건이 맞는 기사님이 확인하고 수락해요. 예상 운송비는 입력하는 대로 바로 바뀌어요." />
      <p className="sr-only" aria-live="polite">{feeAnnounce}</p>
      <form onSubmit={onSubmit} noValidate className="grid gap-4 pb-24 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-6 lg:pb-0">
        <div>
          {/* 칸을 알 수 없는 서버 오류: 자리는 늘 그려 두고(live), 문구가 있을 때만 상자 + 아래 간격 */}
          <Alert live className="mb-4">{error}</Alert>
          <Alert type="info" className="mb-4">새 등록 양식(주소 검색 · 화물 상세 · 결제 방식)으로 바꾸는 중이에요. 지금은 이 화면으로 등록이 되지 않아요. (2차 P2)</Alert>
          <div className="space-y-4">
            {copied && (
              <p className="rounded-lg border border-indigo-200 bg-indigo-50 px-5 py-3 text-[14px] text-indigo-900" role="status">
                요청번호 {copied.shipmentId}의 내용을 불러왔어요. <b className="font-semibold">상차 희망 시각만 새로 정해 주세요.</b>
              </p>
            )}

            <Step n="1" title="어디서 어디로 보내나요?">
              <Field label="상차지 주소" required error={errs.pickupAddress}><Input name="pickupAddress" value={form.pickupAddress} onChange={onChange} placeholder="예) 서울 성동구 성수이로 88" required /></Field>
              <RecentChips list={recent} current={form.pickupAddress} onPick={pick('pickupAddress')} label="상차지" />
              <Field label="하차지 주소" required error={errs.deliveryAddress}><Input name="deliveryAddress" value={form.deliveryAddress} onChange={onChange} placeholder="예) 경기 평택시 포승읍 평택항로 25" required /></Field>
              <RecentChips list={recent} current={form.deliveryAddress} onPick={pick('deliveryAddress')} label="하차지" />
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="거리 (km)" hint="지도 연동 전이라 직접 입력" error={errs.distanceKm}><Input name="distanceKm" type="number" min="0" step="0.1" value={form.distanceKm} onChange={onChange} placeholder="예) 35" /></Field>
                <Field label="받는 분"><Input name="deliveryContactName" value={form.deliveryContactName} onChange={onChange} placeholder="이름" /></Field>
                <Field label="받는 분 연락처" error={errs.deliveryContactPhone}><Input name="deliveryContactPhone" value={form.deliveryContactPhone} onChange={onChange} placeholder="010-0000-0000" inputMode="numeric" /></Field>
              </div>
            </Step>

            <Step n="2" title="어떤 화물을, 어떤 차로 보내나요?">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p id="cargo-type-label" className={`mb-1.5 text-sm font-medium ${errs.cargoType ? 'text-rose-700' : 'text-slate-700'}`}>품목 <span className="text-rose-600" aria-hidden="true">*</span></p>
                  <Dropdown id="cargo-type" labelledBy="cargo-type-label" value={form.cargoType} onChange={pick('cargoType')} options={CARGO_TYPES}
                    invalid={!!errs.cargoType} describedBy={errs.cargoType ? 'cargo-type-error' : undefined}
                    buttonClassName={`h-11 rounded-lg border border-slate-500 bg-white px-3.5 text-sm text-slate-900 focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-600 aria-invalid:bg-rose-50`} focusClass="" />
                  {errs.cargoType && <p id="cargo-type-error" className="mt-1 text-xs text-rose-600">{errs.cargoType}</p>}
                </div>
                <Field label="화물 무게 (kg)" error={errs.cargoWeightKg}><Input name="cargoWeightKg" type="number" min="0.1" max="25000" step="0.1" value={form.cargoWeightKg} onChange={onChange} placeholder="예) 800" /></Field>
              </div>
              <Segment label="필요 차종" value={form.requiredVehicleType} onChange={pick('requiredVehicleType')} options={VEHICLE_OPTIONS} className="[&>p]:text-sm [&>p]:font-medium" />
              <div>
                <p id="tonnage-label" className={`text-sm font-medium ${errs.requiredTonnage ? 'text-rose-700' : 'text-slate-700'}`}>필요 톤수</p>
                <div
                  role="radiogroup"
                  aria-labelledby="tonnage-label"
                  aria-describedby={errs.requiredTonnage ? 'tonnage-error' : undefined}
                  aria-invalid={errs.requiredTonnage ? true : undefined}
                  {...tonKeys.groupProps}
                  className="mt-2 grid grid-cols-5 gap-2 sm:grid-cols-10"
                >
                  {TONNAGES.map((t, i) => {
                    const on = form.requiredTonnage === t
                    return (
                      <button
                        key={t}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        {...tonKeys.itemProps(i)}
                        onClick={() => pick('requiredTonnage')(t)}
                        className={`h-11 rounded-lg text-[15px] font-semibold tabular-nums transition-colors motion-reduce:transition-none ${FOCUS} ${on ? 'bg-slate-900 text-white' : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}
                      >
                        {t}톤
                      </button>
                    )
                  })}
                </div>
                {errs.requiredTonnage && <p id="tonnage-error" className="mt-1 text-xs text-rose-600">{errs.requiredTonnage}</p>}
              </div>
            </Step>

            <Step n="3" title="언제 보내나요?">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="상차 희망 시각" required error={errs.pickupAt}><Input name="pickupAt" type="datetime-local" min={openedAt} value={form.pickupAt} onChange={onChange} required /></Field>
                <Field label="도착 기한" error={errs.deliveryDueAt}><Input name="deliveryDueAt" type="datetime-local" min={form.pickupAt || openedAt} value={form.deliveryDueAt} onChange={onChange} /></Field>
              </div>
              <Field label="요청 사항" hint={`${form.notes.length}/500`} error={errs.notes}><Textarea name="notes" maxLength={500} value={form.notes} onChange={onChange} placeholder="예) 지게차 하차 가능, 도착 30분 전 연락 부탁드립니다." /></Field>
            </Step>
          </div>
        </div>

        {/* 예상 운송비: PC 오른쪽 고정 */}
        <div className="hidden lg:sticky lg:top-8 lg:block lg:self-start">
          <Sheet bodyClassName="px-5 py-5">
            <p className="text-[14px] font-semibold text-slate-700">예상 운송비</p>
            <p className="mt-1 text-[32px] font-bold leading-tight tabular-nums text-slate-900" aria-busy={feeBusy || undefined}>{total}</p>
            {/* 실패 안내: 늘 그려 둔 한 줄 칸 (높이 고정) */}
            <p className="mt-1 h-5 text-[13px] leading-5 text-rose-700">{feeFailed && FEE_FAIL}</p>
            {/* 항목은 늘 그려 둠 (값이 없으면 "-") → 실패 · 첫 계산 때 판 높이가 바뀌지 않게 */}
            <dl className="mt-3 space-y-2 border-t border-slate-100 pt-4 text-[14px]" aria-busy={feeBusy || undefined}>
              {FEE_ROWS.map(([k, key]) => {
                const v = fee?.[key]
                return (
                  <div key={k} className="flex justify-between">
                    <dt className="text-slate-600">{k}</dt>
                    <dd className={`tabular-nums ${v ? 'font-semibold text-slate-900' : 'text-slate-500'}`}>{won(v)}</dd>
                  </div>
                )
              })}
            </dl>
            <p className="mt-4 text-[13px] leading-relaxed text-slate-600">등록할 때 서버에서 같은 공식으로 다시 계산해요. 100원 단위 올림, 추가 요금 없음.</p>
            <Button type="submit" size="lg" className="mt-5 h-12 w-full text-[16px]" busy={loading}>{loading ? '등록 중…' : '이 내용으로 요청 등록'}</Button>
          </Sheet>
        </div>

        {/* 예상 운송비: 휴대폰·태블릿 아래 고정 바 (실패하면 위 작은 줄 글자만 바뀜 → 바 높이 그대로) */}
        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white px-4 py-3 lg:hidden">
          <div className="mx-auto flex max-w-6xl items-center gap-4">
            <div className="shrink-0">
              <p className={`text-[12px] ${feeFailed ? 'text-rose-700' : 'text-slate-600'}`}>{feeFailed ? FEE_FAIL : '예상 운송비'}</p>
              <p className="text-[20px] font-bold leading-tight tabular-nums text-slate-900" aria-busy={feeBusy || undefined}>{total}</p>
            </div>
            <Button type="submit" size="lg" className="h-12 flex-1 text-[16px]" busy={loading}>{loading ? '등록 중…' : '요청 등록'}</Button>
          </div>
        </div>
      </form>
    </>
  )
}

/** 질문형 단계 판: 왼쪽 번호 + 제목 */
function Step({ n, title, children }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white px-5 py-5 sm:px-6">
      <h2 className="flex items-center gap-3 text-[17px] font-bold text-slate-900">
        <span className="grid h-7 w-7 place-items-center rounded-full bg-slate-900 text-[13px] font-bold tabular-nums text-white" aria-hidden="true">{n}</span>
        {title}
      </h2>
      <div className="mt-5 space-y-4">{children}</div>
    </section>
  )
}

/** 복사해 온 요청 → 폼 값 (날짜는 지났을 테니 비움, 품목은 목록에 있는 코드만) */
function fromCopy(c) {
  const str = (v) => (v == null ? '' : String(v))
  const cargo = CARGO_TYPES.find((t) => t.value === c.cargoType)?.value ?? CARGO_TYPES[0].value
  const ton = c.requiredTonnage == null ? '1' : String(Number(c.requiredTonnage))
  return {
    ...EMPTY,
    pickupAddress: str(c.pickupAddress), deliveryAddress: str(c.deliveryAddress),
    deliveryContactName: str(c.deliveryContactName), deliveryContactPhone: str(c.deliveryContactPhone),
    cargoType: cargo, cargoWeightKg: str(c.cargoWeightKg), requiredVehicleType: str(c.requiredVehicleType),
    requiredTonnage: ton, distanceKm: str(c.distanceKm), notes: str(c.notes).slice(0, 500),
  }
}

/** 최근 쓴 주소 칩 (이 브라우저에 저장된 것, 지금 칸에 있는 값은 빼고 최대 4개) */
function RecentChips({ list, current, onPick, label }) {
  const items = list.filter((a) => a !== current).slice(0, 4)
  if (items.length === 0) return null
  return (
    <div role="group" className="-mt-2 flex flex-wrap items-center gap-1.5" aria-label={`최근 쓴 ${label} 주소`}>
      <span className="mr-1 text-[13px] font-semibold text-slate-500">최근</span>
      {items.map((a) => (
        <button
          key={a}
          type="button"
          title={a}
          onClick={() => onPick(a)}
          className={`max-w-full truncate rounded-full border border-slate-200 bg-white px-3 py-1 text-[13px] text-slate-700 hover:border-slate-400 hover:text-slate-900 ${FOCUS}`}
        >
          {a}
        </button>
      ))}
    </div>
  )
}
