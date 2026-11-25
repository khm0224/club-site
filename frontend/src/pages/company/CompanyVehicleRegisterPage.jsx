import { useEffect, useRef, useState } from 'react'
import { useNavigate, useOutletContext, useParams } from 'react-router-dom'
import { Dropdown, Field, Input } from '../../components/common/ui'
import { VEHICLE_BODY_TYPES, registrationVehicleType, vehicleRegistrationSpec, vehicleTemperatureOptions } from '../../utils/vehicleConditions'
import { createCompanyVehicle, updateCompanyVehicle } from '../../api/companyVehicleApi'
import { API_SERVER, errorMessage } from '../../api/axios'
import { CARD, ENTER, INVALID_PLACEHOLDER, enterDelay, officeBtn } from '../../components/company/office'
import { Key, Notice, OfficeHead } from '../../components/company/OfficeParts'
import { FieldError } from '../../components/company/request-form/formParts'
import { SELECT } from '../../components/company/request-form/formStyles'
import { EDITABLE_STATE, PLATE_RE, VEHICLE_PATH, VEHICLE_STATE, plateKey } from '../../components/company/companyVehicle'

/*
 * 화주: 회사 차량 등록 · 수정 (/company/vehicles/new · /:id/edit) — 사무용 겉모양
 * 칸: 차번(수정이면 못 바꿈) · 차종 · 최대 적재량 · 차량 상태 / 사진(선택, JPG · PNG 1장 5MB 이하)
 * 검사 규칙은 예전과 같음 (차번 필수 + 형식 · 적재량 필수 0.01~99.99 소수 둘째 자리). 브라우저 말풍선 대신 칸 아래 문구 + 첫 칸으로 포커스
 * 서버 문구 자리: 사진 → 사진 아래 · 차번/차량 번호 → 차번 아래 · 차종/톤수 → 적재량 아래 · 나머지 → 버튼 위
 * 배차 진행 중(busy) 차량은 잠김: 위에 주의 안내 · 사진 고르기 · 삭제 · 저장 막힘
 * photoData: null = 그대로 · '' = 사진 삭제 · data URL = 새 사진
 */
const EMPTY = { plate: '', type: 'CARGO', tonnage: '', status: 'AVAILABLE' }
const STATE_OPTIONS = EDITABLE_STATE.map(value => ({ value, label: VEHICLE_STATE[value] }))
const LOCKED = 'disabled:cursor-not-allowed disabled:border-gray-200 disabled:bg-gray-100 disabled:text-gray-600 disabled:shadow-none disabled:hover:bg-gray-100'
// 사진 고르기: 진짜 file 칸은 숨기고(sr-only) label 을 버튼 모양으로. 키보드 포커스 · 잠김은 안쪽 칸 기준
const FILE_BTN = `${officeBtn('outline')} cursor-pointer has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-indigo-600 has-[input:focus-visible]:ring-offset-2 has-[input:disabled]:cursor-not-allowed has-[input:disabled]:border-gray-200 has-[input:disabled]:bg-gray-100 has-[input:disabled]:text-gray-600 has-[input:disabled]:shadow-none`

// 같은 규칙, 문구만 칸 아래로 (예전: 브라우저 말풍선 + 차번 형식 한 줄)
function validate(form) {
  const errors = {}
  if (!form.plate.trim()) errors.plate = '차번을 입력해 주세요.'
  else if (!PLATE_RE.test(plateKey(form.plate))) errors.plate = '차번 형식을 확인해 주세요. 예: 경기80바1234'
  const t = String(form.tonnage).trim()
  const n = Number(t)
  if (!t || Number.isNaN(n)) errors.tonnage = '최대 적재량을 입력해 주세요.'
  else if (n < 0.01 || n > 99.99) errors.tonnage = '최대 적재량은 0.01~99.99 t 사이로 입력해 주세요.'
  else if (Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) errors.tonnage = '최대 적재량은 소수점 둘째 자리까지 입력해 주세요.'
  return errors
}
// 서버 문구가 어느 칸 이야기인지
const serverField = message => (/사진/.test(message) ? 'photo' : /차번|차량 ?번호/.test(message) ? 'plate' : /차종|온도/.test(message) ? 'type' : /톤수/.test(message) ? 'tonnage' : 'form')

export default function CompanyVehicleRegisterPage() {
  const { vehicles, reflectVehicle } = useOutletContext()
  const { id } = useParams()
  const navigate = useNavigate()
  const formRef = useRef(null)
  const original = id ? vehicles.find(v => String(v.id) === id) : null
  const locked = !!original?.busy
  const [form, setForm] = useState(() => ({ ...(original ?? EMPTY) }))
  const spec = vehicleRegistrationSpec(form.type)
  const temperatureChanged = original?.verificationStatus === 'APPROVED' && original.type !== form.type
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [photoData, setPhotoData] = useState(null)
  const [readingPhoto, setReadingPhoto] = useState(false)
  const readerRef = useRef(null)
  useEffect(() => () => readerRef.current?.abort(), [])
  const setError = (key, message) => setErrors(e => ({ ...e, [key]: message }))
  const focusField = key => {
    const field = formRef.current?.querySelector(`[data-field="${key}"]`)
    const target = field?.querySelector('button') ?? field
    target?.focus()
  }

  const selectPhoto = event => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!['image/jpeg', 'image/png'].includes(file.type)) return setError('photo', '사진은 JPG 또는 PNG 파일로 선택해 주세요.')
    if (file.size > 5 * 1024 * 1024) return setError('photo', '사진은 5MB 이하로 선택해 주세요.')
    readerRef.current?.abort()
    const reader = new FileReader()
    readerRef.current = reader
    setReadingPhoto(true)
    setError('photo', '')
    reader.onload = () => { setPhotoData(String(reader.result)); setReadingPhoto(false) }
    reader.onerror = () => { setError('photo', '사진을 읽을 수 없습니다. 다시 선택해 주세요.'); setReadingPhoto(false) }
    reader.readAsDataURL(file)
  }
  const removePhoto = () => { readerRef.current?.abort(); setReadingPhoto(false); setPhotoData(''); setError('photo', '') }
  const preview = photoData === null ? original?.imageUrl ? `${API_SERVER}${original.imageUrl}` : null : photoData || null
  const change = (key, value) => { setForm(f => ({ ...f, [key]: value })); setErrors(e => (e[key] || e.form ? { ...e, [key]: '', form: '' } : e)) }

  const save = async event => {
    event.preventDefault()
    if (busy || readingPhoto || locked) return
    const found = validate(form)
    if (found.plate || found.tonnage) {
      setErrors(found)
      focusField(found.plate ? 'plate' : 'tonnage')
      return
    }
    const body = { plate: form.plate.trim(), type: form.type, tonnage: Number(form.tonnage), status: form.status, photoData }
    setBusy(true); setErrors({})
    try {
      const response = id ? await updateCompanyVehicle(id, body) : await createCompanyVehicle(body)
      reflectVehicle(response.data)
      navigate(VEHICLE_PATH, { replace: true })
    } catch (e) {
      const message = errorMessage(e)
      const key = serverField(message)
      setErrors({ [key]: message })
      setBusy(false)
      requestAnimationFrame(() => focusField(key))
    }
  }

  return (
    <>
      <OfficeHead back={{ to: VEHICLE_PATH, label: '회사 차량 목록' }} title={id ? '차량 상세 수정' : '차량 상세 등록'} className={ENTER} style={enterDelay(0)}
        desc="차량 정보를 입력해 주세요. 담당 기사는 실제 배차에 따라 자동으로 표시돼요." />
      <div className={`mt-4 ${ENTER}`} style={enterDelay(1)}>
        <Notice>등록 정보는 회사 차량 목록에 저장돼요. 신규 차량은 미승인으로 등록되며, 임시로 회사 관리자가 목록의 <Key>차량 승인 (임시)</Key> 버튼으로 승인할 수 있어요.</Notice>
      </div>
      <div className={`mt-5 ${ENTER}`} style={enterDelay(2)}>
        {id && !original ? <Notice tone="error">차량 정보를 찾을 수 없어요. 목록으로 돌아가 차량을 다시 선택해 주세요.</Notice> : (
          <form ref={formRef} onSubmit={save} noValidate aria-labelledby="veh-form-h" className={`max-w-4xl ${CARD} ${INVALID_PLACEHOLDER}`}>
            <div className="px-5 py-5 sm:px-6">
              <h2 id="veh-form-h" className="text-[16px] font-bold leading-6 text-gray-900">차량 기본 정보</h2>
              {locked && <Notice tone="warn" className="mt-3">배차 진행 중인 차량은 정보를 수정할 수 없어요.</Notice>}
              <div className="mt-4 grid gap-5 sm:grid-cols-2">
                <Field skin="office" label="차번" required error={errors.plate} hint={id ? '등록된 차번은 바꿀 수 없어요.' : undefined}>
                  <Input data-field="plate" autoFocus required readOnly={!!id} maxLength={20} placeholder="예: 경기80바1234" value={form.plate}
                    className="text-[15px] read-only:bg-gray-50 read-only:text-gray-700" onChange={e => change('plate', e.target.value)} />
                </Field>
                <fieldset disabled={busy || locked || original?.verificationStatus === 'APPROVED'} className="min-w-0">
                  <Field skin="office" label="차종" required hint={original?.verificationStatus === 'APPROVED' ? '승인된 차량의 차체 형태는 변경할 수 없어요.' : undefined}>
                    <Dropdown value={spec.body} onChange={body => change('type', registrationVehicleType(body, spec.temperature))} options={VEHICLE_BODY_TYPES} buttonClassName={`${SELECT} w-full text-[15px]`} />
                  </Field>
                </fieldset>
                <fieldset disabled={busy || locked} className="min-w-0" data-field="type" tabIndex={-1}>
                  <Field skin="office" label="운송 가능 온도" required error={errors.type}
                    hint={spec.body === 'CARGO' ? '카고는 상온 전용으로 등록해요.' : '조절 가능 차량은 운송 요청에 따라 냉장 또는 냉동으로 설정해요.'}>
                    <Dropdown value={spec.temperature} onChange={mode => change('type', registrationVehicleType(spec.body, mode))} options={vehicleTemperatureOptions(spec.body)} buttonClassName={`${SELECT} w-full text-[15px]`} />
                  </Field>
                </fieldset>
                <Field skin="office" label="최대 적재량 (t)" required error={errors.tonnage} hint="0.01~99.99 t, 소수점 둘째 자리까지">
                  <Input data-field="tonnage" required type="number" inputMode="decimal" min="0.01" max="99.99" step="0.01" placeholder="예: 2.5" value={form.tonnage}
                    className="text-[15px] tabular-nums" onChange={e => change('tonnage', e.target.value)} />
                </Field>
                <Field skin="office" label="차량 상태" required>
                  <Dropdown value={form.status} onChange={v => change('status', v)} options={STATE_OPTIONS} buttonClassName={`${SELECT} w-full text-[15px]`} />
                </Field>
              </div>
              {temperatureChanged && <Notice tone="warn" className="mt-3">운송 가능 온도를 변경하면 미승인 상태로 전환돼요. 변경한 기능을 확인한 뒤 차량 승인을 다시 받아 주세요.</Notice>}
            </div>

            <section aria-labelledby="vehicle-photo-title" className="border-t border-gray-200 px-5 py-5 sm:px-6">
              <h2 id="vehicle-photo-title" className="text-[16px] font-bold leading-6 text-gray-900">차량 사진 <span className="ml-1 text-[14px] font-medium text-gray-600">선택</span></h2>
              <p className="mt-1 text-[15px] leading-6 text-gray-700">JPG·PNG 사진 1장, 최대 5MB. 사진 없이도 차량을 등록할 수 있어요.</p>
              {preview && <img src={preview} alt="등록할 차량 사진 미리보기" className="mt-4 max-h-64 w-full max-w-md rounded-lg border border-gray-200 bg-gray-50 object-contain" />}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <label className={FILE_BTN}>
                  <input aria-label="차량 사진 선택" data-field="photo-input" type="file" accept="image/jpeg,image/png" disabled={busy || locked} onChange={selectPhoto} className="sr-only" />
                  {preview ? '사진 바꾸기' : '사진 선택'}
                </label>
                {preview && <button type="button" className={`${officeBtn('outline')} ${LOCKED}`} disabled={busy || locked} onClick={removePhoto}>사진 삭제</button>}
                {readingPhoto && <span role="status" className="text-[14px] text-gray-600">사진 읽는 중…</span>}
              </div>
              <div aria-live="polite"><FieldError field="photo">{errors.photo}</FieldError></div>
              <p className="mt-4 text-[14px] leading-5 text-gray-600">자동차등록증 · 보험가입증명서 · 자동차검사 증명서 첨부는 준비 중이에요.</p>
            </section>

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-gray-200 px-5 py-4 sm:px-6">
              <div role="alert" className="mr-auto min-w-0">{errors.form && <Notice tone="error" data-field="form" tabIndex={-1}>{errors.form}</Notice>}</div>
              <button type="button" className={officeBtn('outline', 'lg')} onClick={() => navigate(VEHICLE_PATH)}>취소</button>
              <button type="submit" data-submit className={`${officeBtn('primary', 'lg')} min-w-[112px] ${LOCKED}`} aria-busy={busy || undefined}
                onClick={busy ? e => e.preventDefault() : undefined} disabled={readingPhoto || locked}>
                {busy ? '저장 중…' : id ? '수정 완료' : '차량 등록'}
              </button>
            </div>
          </form>
        )}
      </div>
    </>
  )
}
