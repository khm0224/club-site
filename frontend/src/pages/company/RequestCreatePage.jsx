import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { createRequest, estimateFee } from '../../api/requestApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, Card, Field, Input, Loading, PageTitle, Select, Textarea } from '../../components/common/ui'
import { VerifyRequired } from '../../components/verification/VerifyParts'
import { useLayoutMe } from '../../components/verification/useLayoutMe'
import { CARGO_TYPES, VEHICLE_TYPES, won, phoneFormat } from '../../utils/format'

// 운송 요청 등록 — 입력이 바뀔 때마다 서버에 예상 요금을 물어봅니다(요금은 서버가 계산).
const EMPTY = {
  pickupAddress: '', deliveryAddress: '', receiverName: '', receiverPhone: '',
  cargoType: CARGO_TYPES[0], cargoWeight: '', requiredVehicleType: '', requiredTonnage: '1',
  distanceKm: '', pickupAt: '', deliveryDueAt: '', memo: '',
}
const orNull = (v) => (v === '' ? null : v)
// 휴대폰 번호 11자리 (010-0000-0000)
const PHONE_RE = /^01\d-\d{4}-\d{4}$/

export default function RequestCreatePage() {
  const [form, setForm] = useState(EMPTY)
  const [fee, setFee] = useState(null)
  const [error, setError] = useState('')
  const [phoneError, setPhoneError] = useState('')
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()
  const { me } = useLayoutMe()

  const onChange = (e) => {
    const { name, value } = e.target
    // 받는 분 연락처는 010-1111-1111 형식으로 자동 변환
    if (name === 'receiverPhone') setPhoneError('')
    setForm({ ...form, [name]: name === 'receiverPhone' ? phoneFormat(value) : value })
  }

  // 요금 미리보기 (입력 멈추고 0.4초 뒤 호출)
  useEffect(() => {
    const t = setTimeout(async () => {
      try {
        const res = await estimateFee({
          distanceKm: orNull(form.distanceKm),
          requiredTonnage: orNull(form.requiredTonnage),
          requiredVehicleType: orNull(form.requiredVehicleType),
          cargoType: form.cargoType,
        })
        setFee(res.data)
      } catch {
        setFee(null)
      }
    }, 400)
    return () => clearTimeout(t)
  }, [form.distanceKm, form.requiredTonnage, form.requiredVehicleType, form.cargoType])

  const onSubmit = async (e) => {
    e.preventDefault()
    setError('')
    // 연락처는 선택 항목 — 입력했다면 11자리여야 함
    if (form.receiverPhone && !PHONE_RE.test(form.receiverPhone)) {
      setPhoneError('연락처 11자리를 모두 입력해 주세요.')
      return
    }
    setLoading(true)
    try {
      const body = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, orNull(v)]))
      const res = await createRequest(body)
      navigate(`/company/requests/${res.data.shipmentId}`, { replace: true })
    } catch (err) {
      setError(errorMessage(err))
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } finally {
      setLoading(false)
    }
  }

  // 미인증이면 폼 대신 안내 (서버도 403). me 를 못 불러왔으면(null) 폼을 보여주고 서버 응답에 맡김
  if (me === undefined) return <Loading />
  if (me && me.verificationStatus !== 'APPROVED') {
    return (
      <>
        <PageTitle title="운송 요청" />
        <VerifyRequired
          title="인증을 완료해야 운송 요청을 등록할 수 있어요"
          desc={me.company ? '본인인증과 사업자 인증을 마쳐 주세요.' : '본인인증만 마치면 바로 등록할 수 있어요.'}
          to="/company/verify"
        />
      </>
    )
  }

  const feeRows = fee && [
    ['기본 요금', fee.baseFee], ['거리 요금', fee.distanceFee], ['톤수 요금', fee.tonnageFee],
    ['차종 추가', fee.vehicleFee], ['화물 추가', fee.cargoFee],
  ]

  return (
    <>
      <PageTitle title="운송 요청" desc="요청을 등록하면 조건에 맞는 기사님이 확인하고 수락합니다." />
      <form onSubmit={onSubmit} className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Alert>{error}</Alert>

          <Card className="space-y-4">
            <h2 className="font-bold">경로</h2>
            <Field label="상차지 주소" required><Input name="pickupAddress" value={form.pickupAddress} onChange={onChange} placeholder="예) 서울 성동구 성수이로 88" required /></Field>
            <Field label="하차지 주소" required><Input name="deliveryAddress" value={form.deliveryAddress} onChange={onChange} placeholder="예) 경기 평택시 포승읍 평택항로 25" required /></Field>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="거리 (km)" hint="1차는 직접 입력"><Input name="distanceKm" type="number" min="0" step="0.1" value={form.distanceKm} onChange={onChange} placeholder="0" /></Field>
              <Field label="받는 분"><Input name="receiverName" value={form.receiverName} onChange={onChange} /></Field>
              <Field label="받는 분 연락처" error={phoneError}><Input name="receiverPhone" value={form.receiverPhone} onChange={onChange} placeholder="010-0000-0000" inputMode="numeric" aria-invalid={!!phoneError} /></Field>
            </div>
          </Card>

          <Card className="space-y-4">
            <h2 className="font-bold">화물 · 차량</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="화물 종류" required>
                <Select name="cargoType" value={form.cargoType} onChange={onChange}>{CARGO_TYPES.map((c) => <option key={c}>{c}</option>)}</Select>
              </Field>
              <Field label="화물 무게 (kg)"><Input name="cargoWeight" type="number" min="0.1" step="0.1" value={form.cargoWeight} onChange={onChange} placeholder="예) 800" /></Field>
              <Field label="필요 차종">
                <Select name="requiredVehicleType" value={form.requiredVehicleType} onChange={onChange}>
                  <option value="">무관</option>
                  {VEHICLE_TYPES.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
                </Select>
              </Field>
              <Field label="필요 톤수 (t)">
                <Select name="requiredTonnage" value={form.requiredTonnage} onChange={onChange}>
                  {['1', '1.4', '2.5', '3.5', '5', '8', '11', '25'].map((t) => <option key={t} value={t}>{t}톤</option>)}
                </Select>
              </Field>
            </div>
          </Card>

          <Card className="space-y-4">
            <h2 className="font-bold">일정 · 요청 사항</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="상차 희망 시각" required><Input name="pickupAt" type="datetime-local" value={form.pickupAt} onChange={onChange} required /></Field>
              <Field label="도착 기한"><Input name="deliveryDueAt" type="datetime-local" value={form.deliveryDueAt} onChange={onChange} /></Field>
            </div>
            <Field label="요청 사항" hint={`${form.memo.length}/500`}><Textarea name="memo" maxLength={500} value={form.memo} onChange={onChange} placeholder="예) 지게차 하차 가능, 도착 30분 전 연락 부탁드립니다." /></Field>
          </Card>
        </div>

        {/* 요금 미리보기 */}
        <div className="lg:sticky lg:top-8 lg:self-start">
          <Card>
            <p className="text-sm font-semibold text-slate-500">예상 운송비</p>
            <p className="mt-1 text-3xl font-extrabold text-indigo-700">{fee ? won(fee.total) : '-'}</p>
            {feeRows && (
              <div className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-sm">
                {feeRows.map(([k, v]) => (
                  <div key={k} className="flex justify-between"><span className="text-slate-500">{k}</span><span className={v ? 'font-medium' : 'text-slate-300'}>{won(v)}</span></div>
                ))}
              </div>
            )}
            <p className="mt-4 text-xs leading-relaxed text-slate-500">최종 요금은 등록 시 서버에서 다시 계산됩니다. 100원 단위 올림.</p>
            <Button type="submit" className="mt-5 w-full py-3" disabled={loading}>{loading ? '등록 중…' : '요청 등록'}</Button>
          </Card>
        </div>
      </form>
    </>
  )
}
