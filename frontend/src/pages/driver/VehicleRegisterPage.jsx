import { useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import { registerVehicle } from '../../api/vehicleApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, consoleButtonClass, FOCUS, Field, Input, Loading, Plate } from '../../components/common/ui'
import { Icon } from '../../components/common/consoleIcons'
import { useRadioKeys } from '../../components/common/useRadioKeys'
import GarageShowcase from '../../components/trucks/GarageShowcase'
import VehicleDetailFields from '../../components/driver/VehicleDetailFields'
import { EMPTY_DETAILS, detailsBody } from '../../components/driver/vehicleDetails'
import { VerifyRequired } from '../../components/verification/VerifyParts'
import { useLayoutMe } from '../../components/verification/useLayoutMe'
import { TONNAGES, VEHICLE_TYPES, isCommercialPlate } from '../../utils/format'
import { VEHICLE_BODY_TYPES, registrationVehicleType, vehicleRegistrationSpec, vehicleTemperatureOptions } from '../../utils/vehicleConditions'

/*
 * 기사: 차량 등록 (/driver/vehicles/new) — 차량 · 내 정보 화면에서 [+ 차량 등록]으로 들어옴
 * 번호(입력하는 대로 번호판 미리보기) → 차종 → 톤수 → 리프트 · 적재함 크기(선택, P3-7) → [차량 등록하기]
 * 성공하면 차량 목록으로 돌아가 그 차량에 "방금 등록" 표시, 실패하면 이 화면에 사유 (서버 문구 그대로)
 *   번호 관련 사유(PLATE_WORDS) → 차량 번호 칸 아래 오류 + 칸에 포커스
 *   그 밖(차종 · 톤수 불일치, 인증, 서버 오류) → 버튼 위 Alert. 차종 · 톤수 불일치면 고른 차종으로 포커스
 *   화면에서는 빈 번호 · 번호판 모양(PLATE_RE)까지 막음. 등록된 차량인지 · 자가용 여부는 서버가 판단
 * 기사 인증 전이면 폼 대신 인증 안내 (서버도 403)
 * 오른쪽(휴대폰은 폼 아래): 고른 차종 · 톤수대로 바뀌는 차고 미리보기 (GarageShowcase, 꾸밈용 — 보내는 값과 무관)
 *   휴대폰에서 미리보기가 폼을 밀어내지 않게 폼을 먼저 둠 → 360px 첫 화면에 차량 번호 칸 (번호판 모양은 칸 바로 아래 PlatePreview 가 보여 줌)
 * 모양 (D-08, 작은모양_통일 규칙): 모서리 0 · 칸 48px 2px 검정 · 이름표 17px 800 · 고르는 칸 = FilterBar 모양(48px, 고른 칸 검정) · 움직임 없음
 * 데이터: registerVehicle({ plateNumber, vehicleType, tonnage, hasLift, cargoLengthCm, cargoWidthCm, cargoHeightCm })
 */
const EMPTY = { plateNumber: '', vehicleType: 'CARGO', tonnage: '1', ...EMPTY_DETAILS }
// 번호판 모양이 다 갖춰졌는지 (경기12바3456 · 12바3456 · 123바4567). 다 입력하기 전엔 경고를 띄우지 않으려고
const PLATE_RE = /^(?:[가-힣]{2})?\d{2,3}[가-힣]\d{4}$/
const EMPTY_PLATE = '차량 번호를 입력해 주세요.' // 백엔드 VehicleCreateRequest 와 같은 문구
const BAD_PLATE = '차량 번호 형식이 올바르지 않아요. 예) 경기12바3456' // 서버(Formats.isPlateNumber)와 같은 모양만 보냄
const SPEC_MISMATCH = '차종 또는 톤수가 등록 정보와 다릅니다.'
// 이 말이 들어 있으면 차량 번호 칸 오류 (VehicleServiceImpl · MockVerifiers · VehicleOwnershipRule 문구 기준)
const PLATE_WORDS = ['차량 번호', '차량번호', '자가용 차량', '명의', '운송사의 차량', '수탁 차주', '지입 차량', '운행 중인 차량']

// 고르는 칸: FilterBar 와 같은 모양 (48px 네모 · 1px 검정 · 고른 칸 검정 바탕 흰 글자). 키보드는 useRadioKeys (옮기면 바로 고름)
const CHOICE = `h-12 min-w-0 rounded-none border border-neutral-900 px-1 text-[16px] leading-6 tabular-nums transition-colors motion-reduce:transition-none ${FOCUS}`
const CHOICE_ON = 'bg-neutral-900 font-extrabold text-white'
const CHOICE_OFF = 'bg-white font-bold text-neutral-900 hover:bg-neutral-100'
const LABEL = 'text-[17px] font-extrabold leading-6 text-neutral-900'

function ChoiceGrid({ labelId, options, value, onChange, cols, keys, wrap = false }) {
  return (
    <div role="radiogroup" aria-labelledby={labelId} {...keys.groupProps} className={`mt-2 grid gap-2 ${cols}`}>
      {options.map((o, i) => {
        const on = value === o.value
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} {...keys.itemProps(i)} onClick={() => onChange(o.value)} className={`${CHOICE} ${wrap ? 'whitespace-normal leading-5' : 'whitespace-nowrap'} ${on ? CHOICE_ON : CHOICE_OFF}`}>
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export default function VehicleRegisterPage() {
  const { me } = useLayoutMe()
  const navigate = useNavigate()
  const [form, setForm] = useState(EMPTY)
  const [busy, setBusy] = useState(false)
  const [plateErr, setPlateErr] = useState('') // 차량 번호 칸 아래 오류
  const [serverErr, setServerErr] = useState('') // 칸이 없는 오류 (버튼 위 Alert)
  const plateRef = useRef(null)
  const typeRef = useRef(null)
  const hintId = useId()
  const editForm = (patch) => { setForm((f) => ({ ...f, ...patch })); setPlateErr(''); setServerErr('') }
  const spec = vehicleRegistrationSpec(form.vehicleType)
  const temperatureOptions = vehicleTemperatureOptions(spec.body)
  const changeBody = body => editForm({ vehicleType: registrationVehicleType(body, spec.temperature) })
  const changeTemperature = mode => editForm({ vehicleType: registrationVehicleType(spec.body, mode) })
  const tonKeys = useRadioKeys({ values: TONNAGES, value: form.tonnage, onChange: (t) => editForm({ tonnage: t }) })
  const typeKeys = useRadioKeys({ values: VEHICLE_BODY_TYPES.map(type => type.value), value: spec.body, onChange: changeBody })
  const temperatureKeys = useRadioKeys({ values: temperatureOptions.map(mode => mode.value), value: spec.temperature, onChange: changeTemperature })

  // 문구를 칸에 붙인 뒤(aria-describedby 연결까지 끝난 다음) 칸에 포커스
  const showPlateError = (msg) => {
    flushSync(() => setPlateErr(msg))
    plateRef.current?.focus()
  }

  const onSubmit = async (e) => {
    e.preventDefault()
    if (busy) return
    setPlateErr('')
    setServerErr('')
    const plate = form.plateNumber.trim()
    if (!plate) return showPlateError(EMPTY_PLATE)
    if (!PLATE_RE.test(plate.replace(/\s/g, ''))) return showPlateError(BAD_PLATE)
    setBusy(true)
    try {
      const res = await registerVehicle({ ...form, plateNumber: plate, ...detailsBody(form) })
      const v = res.data
      const message = v?.ownerType === 'COMPANY' ? `${v.ownerCompanyName ?? '운송사'} 명의로 등록되고 나에게 배정됐어요.` : '내 명의 차량으로 등록됐어요.'
      navigate('/driver/vehicles', { state: { added: { plate: v?.plateNumber ?? plate, message } } })
    } catch (err) {
      const msg = errorMessage(err)
      setBusy(false)
      if (PLATE_WORDS.some((w) => msg.includes(w))) return showPlateError(msg)
      setServerErr(msg)
      if (msg.startsWith(SPEC_MISMATCH)) typeRef.current?.querySelector('[role="radio"][aria-checked="true"]')?.focus()
    }
  }

  const back = (
    <Link to="/driver/vehicles" className={`mb-2 inline-flex h-12 items-center gap-1 rounded-none text-[16px] font-extrabold text-neutral-900 underline underline-offset-4 hover:text-neutral-700 ${FOCUS}`}>
      <Icon name="left" />
      차량 · 내 정보
    </Link>
  )

  if (me === undefined) return <Loading tone="console" />
  if (me && me.verificationStatus !== 'APPROVED') {
    return (
      <div className="max-w-[640px]">
        {back}
        <VerifyRequired title="기사 인증 후 차량을 등록할 수 있어요" desc="영업용(노란 번호판) 차량만 등록할 수 있어요." to="/driver/verify" />
      </div>
    )
  }

  const typeLabel = VEHICLE_TYPES.find((t) => t.value === form.vehicleType)?.label ?? '카고'
  const plate = form.plateNumber.replace(/\s/g, '')

  return (
    <div className="max-w-[1320px] break-keep">
      {back}
      <h1 className="text-[26px] font-black leading-[34px] text-neutral-900">차량 등록</h1>
      <p className="mt-1 text-[16px] font-semibold leading-6 text-neutral-600">영업용(노란 번호판)만 등록할 수 있어요. 차종 · 톤수가 차량 등록 정보와 같아야 해요.</p>

      <div className="mt-4 grid gap-5 sm:mt-6 lg:grid-cols-[minmax(0,600px)_minmax(0,1fr)] lg:items-start">
      <form onSubmit={onSubmit} noValidate className="-mx-4 space-y-7 rounded-none border-y border-neutral-900 bg-white px-4 py-5 sm:mx-0 sm:border sm:px-7 sm:py-6">
        <div>
          <Field tone="console" label="차량 번호" required error={plateErr}>
            <Input
              ref={plateRef}
              tone="console"
              className="tabular-nums"
              value={form.plateNumber}
              onChange={(e) => editForm({ plateNumber: e.target.value })}
              placeholder="경기12바3456"
              required
              autoFocus
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="off"
              enterKeyHint="done"
              // 오류 줄(Field)이 먼저, 그다음 번호판 안내 줄
              aria-describedby={plate ? hintId : undefined}
            />
          </Field>
          <div className="mt-3"><PlatePreview value={form.plateNumber} hintId={hintId} /></div>
        </div>

        <div ref={typeRef}>
          <p id="type-label" className={LABEL}>차종</p>
          <ChoiceGrid labelId="type-label" options={VEHICLE_BODY_TYPES} value={spec.body} onChange={changeBody} cols="grid-cols-3" keys={typeKeys} />
          <p id="temperature-label" className={`mt-5 ${LABEL}`}>운송 가능 온도</p>
          <ChoiceGrid labelId="temperature-label" options={temperatureOptions} value={spec.temperature} onChange={changeTemperature} cols={spec.body === 'CARGO' ? 'grid-cols-1' : 'grid-cols-2'} keys={temperatureKeys} wrap />
          <p className="mt-2 text-[15px] leading-6 text-neutral-600">{spec.body === 'CARGO' ? '카고는 상온 전용으로 등록해요.' : '조절 가능 차량은 요청별로 냉장 또는 냉동 온도로 운행해요.'}</p>
        </div>

        <div>
          <p id="tonnage-label" className={LABEL}>적재 톤수</p>
          {/* 라디오 묶음: Tab 한 번에 들어오고 방향키 · Home · End 로 옮기며 고름 */}
          <ChoiceGrid labelId="tonnage-label" options={TONNAGES.map((t) => ({ value: t, label: `${t}톤` }))} value={form.tonnage} onChange={(t) => editForm({ tonnage: t })} cols="grid-cols-4 sm:grid-cols-5" keys={tonKeys} />
        </div>

        {/* P3-7: 리프트 · 적재함 크기 (선택) */}
        <VehicleDetailFields tone="console" value={form} onChange={(d) => editForm(d)} />

        {/* 칸이 없는 오류: 늘 그려 둔 자리 (design.md 3.5) */}
        <Alert live tone="console">{serverErr}</Alert>

        <div className="flex flex-col-reverse gap-2 border-t border-neutral-300 pt-5 sm:flex-row sm:justify-end">
          <Link to="/driver/vehicles" className={consoleButtonClass('outline', 'lg')}>취소</Link>
          <Button tone="console" type="submit" size="lg" busy={busy}>{busy ? '등록 중…' : '차량 등록하기'}</Button>
        </div>
      </form>
      {/* 차고 미리보기: PC는 오른쪽에 고정, 휴대폰은 폼 아래 (꾸밈용) */}
      <div className="lg:sticky lg:top-8">
        <GarageShowcase tone="console" type={form.vehicleType} label={typeLabel} tonnage={form.tonnage} plate={plate} />
      </div>
      </div>
    </div>
  )
}

/** 입력 중인 번호판 미리보기: 영업용(바 · 사 · 아 · 자 · 배)이면 노란 번호판. 등록 가능 여부의 최종 판단은 서버 */
function PlatePreview({ value, hintId }) {
  const plate = value.replace(/\s/g, '')
  if (!plate) return null
  const complete = PLATE_RE.test(plate)
  const commercial = isCommercialPlate(plate)
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <Plate tone="console" number={plate} />
      {/* 안내 문구는 세 가지 중 하나라 바뀔 때만 읽힘 (번호판은 글자마다 바뀌므로 live 밖) */}
      <p id={hintId} aria-live="polite" className={`text-[16px] leading-6 ${complete && !commercial ? 'font-extrabold text-amber-800' : 'font-semibold text-neutral-600'}`}>
        {!complete ? '예) 경기12바3456 처럼 끝까지 넣어 주세요.' : commercial ? '영업용 번호판이에요.' : '자가용 번호판이에요. 영업용(바 · 사 · 아 · 자)만 등록돼요.'}
      </p>
    </div>
  )
}
