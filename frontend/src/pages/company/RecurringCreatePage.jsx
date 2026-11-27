import { useEffect, useId, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { getRequest } from '../../api/requestApi'
import { createRecurring } from '../../api/recurringApi'
import { errorMessage } from '../../api/axios'
import { Field, FOCUS, Input, Loading } from '../../components/common/ui'
import { BlockedNotice, Key, Notice, OfficeHead } from '../../components/company/OfficeParts'
import { CountStepper, FieldError, Required } from '../../components/company/request-form/formParts'
import { NOTE } from '../../components/company/request-form/formStyles'
import { CARD, ENTER, enterDelay, officeBtn } from '../../components/company/office'
import { cargoExtras, cargoText, nameOf, routeText } from '../../components/company/shipmentRow'
import { recurringFieldOf, validateRecurring } from '../../utils/recurringForm'
import { dateTime, num, vehicleLabel } from '../../utils/format'
import DemoFillButton from '../../demo/DemoFillButton'
import { demoRecurring } from '../../demo/demoFill'

/*
 * 화주: 정기 배송으로 설정 (P5-1, /company/requests/:id/recurring) — 사무용 겉모양 (운송 요청 등록과 같은 칸 · 체크 줄)
 * 요청 상세의 [정기 배송으로 설정]으로 들어옴. 이 요청을 "틀"로 정한 요일마다 자동 등록
 * 위: 원본 요청 요약(경로 · 화물 · 차량). 아래: 반복 요일(월~일 토글) · 상차 시각 · 기간 · 대수 · 우선 배정(이 요청의 기사가 있으면) · 취급 불가 화물 확인(필수)
 * 검사는 서버와 같은 규칙 · 같은 문구(utils/recurringForm)로 칸 아래에. 서버 400 도 문구로 칸을 찾아 그 아래, 못 찾으면 버튼 위
 * 저장하면 정기 배송 목록(/company/recurring)으로 (서버 문구를 알림으로)
 * 데이터: getRequest(id) / createRecurring({ templateShipmentId, repeatDays, pickupTime, startDate, endDate, vehicleCount, preferredDriverId, excludedCargoConfirmed })
 */
const DAYS = [['MON', '월'], ['TUE', '화'], ['WED', '수'], ['THU', '목'], ['FRI', '금'], ['SAT', '토'], ['SUN', '일']]
const DAY_BTN = `h-11 rounded-lg border text-[16px] font-semibold transition-colors duration-(--co-d1) ease-(--co-eio) motion-reduce:transition-none ${FOCUS}`

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
const fieldProps = (errors, key) => (errors[key] ? { error: errors[key] } : {})

export default function RecurringCreatePage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [reloading, setReloading] = useState(false)
  const [form, setForm] = useState(null)
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('') // 칸을 못 찾은 서버 문구
  const [busy, setBusy] = useState(false)
  const uid = useId()

  const fill = (d) => {
    setData(d)
    const start = addDays(new Date(), 1)
    setForm({
      days: [],
      pickupTime: (d.pickupAt ?? '').slice(11, 16) || '09:00', // 원본 요청의 상차 시각을 기본값으로
      startDate: ymd(start),
      endDate: ymd(addDays(start, 89)),
      vehicleCount: 1,
      preferDriver: !!d.assignment?.driverId && d.status !== 'CANCELLED',
      confirmed: false,
    })
  }
  useEffect(() => {
    let alive = true
    getRequest(id)
      .then((res) => alive && fill(res.data))
      .catch((err) => alive && setLoadError(errorMessage(err)))
    return () => { alive = false }
  }, [id])
  const reload = async () => {
    setReloading(true)
    try { fill((await getRequest(id)).data); setLoadError('') } catch (err) { setLoadError(errorMessage(err)) } finally { setReloading(false) }
  }

  const back = { to: `/company/requests/${id}`, label: '요청 상세' }
  // 발표용: 요일 · 시각 · 대수 · 확인을 한 번에 채움 (저장은 발표자가)
  const demoFill = () => { setForm((f) => (f ? { ...f, ...demoRecurring() } : f)); setErrors({}); setError('') }
  const head = <OfficeHead back={back} title="정기 배송으로 설정" desc="같은 경로를 정해진 요일마다 자동으로 요청해요." className={ENTER} style={enterDelay(0)}
    right={form && <DemoFillButton onClick={demoFill} />} />
  if (!data || !form) {
    if (!loadError) return <Loading />
    return <div className="max-w-[720px]">{head}<div className="mt-5"><BlockedNotice message={loadError} onRetry={reload} busy={reloading} /></div></div>
  }

  // 고친 칸의 오류는 지움 (버튼 위 서버 문구도)
  const set = (patch) => {
    setForm((f) => ({ ...f, ...patch }))
    setError('')
    setErrors((prev) => {
      const keys = Object.keys(patch)
      if (!keys.some((k) => prev[k])) return prev
      const next = { ...prev }
      keys.forEach((k) => delete next[k])
      return next
    })
  }
  const toggleDay = (code) => set({ days: form.days.includes(code) ? form.days.filter((x) => x !== code) : [...form.days, code] })
  const driver = data.assignment
  const canPrefer = !!driver?.driverId && data.status !== 'CANCELLED'

  // 오류를 붙인 뒤(aria-describedby 연결까지) 첫 오류 칸으로
  const showErrors = (errs) => {
    flushSync(() => setErrors(errs))
    const first = Object.keys(errs)[0]
    const el = document.querySelector(`[data-field="${first}"]`)
    // 대수(−/+ 묶음)는 묶음이 포커스를 못 받아 안의 누를 수 있는 버튼으로
    ;(el?.matches('input, button') ? el : el?.querySelector('button:not([disabled])'))?.focus()
  }

  const onSubmit = async (e) => {
    e.preventDefault()
    if (busy) return
    setError('')
    const errs = validateRecurring(form, ymd(new Date()))
    if (Object.keys(errs).length) return showErrors(errs)
    setBusy(true)
    try {
      const res = await createRecurring({
        templateShipmentId: Number(id),
        repeatDays: form.days,
        pickupTime: form.pickupTime,
        startDate: form.startDate,
        endDate: form.endDate,
        vehicleCount: form.vehicleCount,
        preferredDriverId: form.preferDriver && canPrefer ? driver.driverId : null,
        excludedCargoConfirmed: form.confirmed,
      })
      // 서버 문구: "정기 배송을 만들었습니다. 오늘부터 3일 안에 해당하는 N일 치 요청을 바로 만들었습니다." (이후 날짜는 새벽에 자동)
      navigate('/company/recurring', { state: { created: `${res?.message ?? '정기 배송을 만들었습니다.'} 그 뒤 날짜는 매일 새벽에 3일 앞까지 자동으로 만들어져요.` } })
    } catch (err) {
      const msg = errorMessage(err)
      const field = recurringFieldOf(msg)
      setBusy(false)
      if (field && (field !== 'preferDriver' || canPrefer)) showErrors({ [field]: msg })
      else setError(msg)
    }
  }

  const ids = { days: `${uid}-days`, countErr: `${uid}-count-err`, prefer: `${uid}-prefer`, preferErr: `${uid}-prefer-err`, confirmErr: `${uid}-confirm-err` }
  const cargo = [cargoText(data), ...cargoExtras(data)].join(' · ')

  return (
    <div className="max-w-[720px]">
      {head}

      <section aria-labelledby={`${uid}-tpl`} className={`mt-5 px-5 py-4 ${CARD} ${ENTER}`} style={enterDelay(1)}>
        <h2 id={`${uid}-tpl`} className="text-[14px] font-medium leading-5 text-gray-600">원본 요청</h2>
        <p className="mt-1 text-[17px] font-bold leading-6 text-gray-900">{nameOf(data)}</p>
        {data.title?.trim() && <p className="text-[15px] font-medium leading-6 text-gray-800">{routeText(data)}</p>}
        <p className="mt-1 text-[15px] leading-6 text-gray-800">
          <Key>{vehicleLabel(data.requiredVehicleType)} {num(data.requiredTonnage, '톤')}</Key> · {cargo}{data.distanceKm != null && <> · <Key>{num(data.distanceKm, 'km')}</Key></>}
        </p>
        <p className="text-[15px] leading-6 tabular-nums text-gray-800">상차 {dateTime(data.pickupAt)}</p>
        <p className={`mt-2 ${NOTE}`}>이 요청의 조건(주소 · 화물 · 차량 · 운임)을 그대로 복사해 만들어요.</p>
      </section>

      <form onSubmit={onSubmit} noValidate className={`mt-4 space-y-6 px-5 py-6 ${CARD} ${ENTER}`} style={enterDelay(2)}>
        <fieldset aria-describedby={errors.days ? ids.days : undefined}>
          <legend className={`text-[14px] font-medium ${errors.days ? 'text-rose-700' : 'text-gray-700'}`}>반복 요일<Required /></legend>
          <div className="mt-1.5 grid grid-cols-7 gap-1.5 sm:gap-2">
            {DAYS.map(([code, label], i) => {
              const on = form.days.includes(code)
              return (
                <button key={code} type="button" aria-pressed={on} onClick={() => toggleDay(code)} data-field={i === 0 ? 'days' : undefined}
                  className={`${DAY_BTN} ${on ? 'border-indigo-700 bg-indigo-700 text-white hover:bg-indigo-800' : errors.days ? 'border-rose-300 bg-rose-50 text-gray-800' : 'border-gray-300 bg-white text-gray-800 hover:bg-gray-50'}`}>
                  {label}
                </button>
              )
            })}
          </div>
          <FieldError id={ids.days}>{errors.days}</FieldError>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field skin="office" label="상차 시각" required {...fieldProps(errors, 'pickupTime')}>
            <Input name="pickupTime" data-field="pickupTime" type="time" value={form.pickupTime} onChange={(e) => set({ pickupTime: e.target.value })} />
          </Field>
          <div>
            <p className={`mb-1.5 text-[14px] font-medium ${errors.vehicleCount ? 'text-rose-700' : 'text-gray-700'}`}>차량 대수</p>
            <CountStepper label="차량 대수" value={form.vehicleCount} min={1} max={10} unit="대" field="vehicleCount" invalid={!!errors.vehicleCount}
              describedBy={errors.vehicleCount ? ids.countErr : undefined} onChange={(n) => set({ vehicleCount: n })} />
            {errors.vehicleCount ? <FieldError id={ids.countErr}>{errors.vehicleCount}</FieldError> : <p className={`mt-1.5 ${NOTE}`}>회차마다 만들 트럭 수 (1~10)</p>}
          </div>
          <Field skin="office" label="시작일" required {...fieldProps(errors, 'startDate')}>
            <Input name="startDate" data-field="startDate" type="date" min={ymd(new Date())} value={form.startDate} onChange={(e) => set({ startDate: e.target.value })} />
          </Field>
          <Field skin="office" label="종료일" required hint="기간은 최대 366일" {...fieldProps(errors, 'endDate')}>
            <Input name="endDate" data-field="endDate" type="date" min={form.startDate} value={form.endDate} onChange={(e) => set({ endDate: e.target.value })} />
          </Field>
        </div>

        {/* 체크 줄: 판 안의 판이 되지 않게 테두리 · 바탕 없이 위아래 선으로만 나눔 */}
        <div className="divide-y divide-gray-100 border-t border-gray-100">
          {canPrefer && (
            <CheckLine checked={form.preferDriver} onChange={(v) => set({ preferDriver: v })} field="preferDriver" error={errors.preferDriver} errorId={ids.preferErr}
              noteId={ids.prefer} note="자동으로 만든 요청을 이 기사에게 먼저 제안해요. 거절하거나 기한이 지나면 다른 기사에게도 공개돼요.">
              이번 기사에게 우선 배정 ({driver.driverName})
            </CheckLine>
          )}
          <CheckLine checked={form.confirmed} onChange={(v) => set({ confirmed: v })} field="confirmed" error={errors.confirmed} errorId={ids.confirmErr}>
            위험물 · 유해화학물질, 무진동 차량이 필요한 정밀 장비, 해외 운송 화물이 아닙니다.<Required />
          </CheckLine>
        </div>

        <div className="border-t border-gray-100 pt-5">
          <div aria-live="polite">{error && <Notice tone="error" className="mb-4">{error}</Notice>}</div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Link to={`/company/requests/${id}`} className={officeBtn('outline', 'lg')}>취소</Link>
            <button type="submit" aria-busy={busy || undefined} className={`${officeBtn('primary', 'lg')} px-6`}>{busy ? '만드는 중…' : '정기 배송 만들기'}</button>
          </div>
        </div>
      </form>
    </div>
  )
}

/** 체크 한 줄 (판 없이): 줄 전체가 label (44px 이상) · 설명 15px gray-700 · 오류는 그 아래 (FieldError) */
function CheckLine({ checked, onChange, field, error, errorId, note, noteId, children }) {
  return (
    <div className="py-3">
      <label className="flex min-h-11 cursor-pointer items-start gap-3 text-[15px] font-medium leading-6 text-gray-900">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} data-field={field}
          aria-invalid={error ? true : undefined} aria-describedby={[noteId && note ? noteId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined}
          className={`mt-[3px] size-[18px] shrink-0 accent-indigo-700 ${FOCUS}`} />
        <span className="min-w-0">
          <span className={error ? 'text-rose-700' : undefined}>{children}</span>
          {note && <span id={noteId} className={`mt-0.5 block font-normal ${NOTE}`}>{note}</span>}
        </span>
      </label>
      {error && <div className="pl-[30px]"><FieldError id={errorId}>{error}</FieldError></div>}
    </div>
  )
}
