import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { applyDriverVerification, getMyVerification } from '../../api/verificationApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, Field, FOCUS, Input, LineIcon, Loading, PageHead, VerifyBadge } from '../../components/common/ui'
import { CheckResults, DemoFill, PhoneVerify, Row, StepCard, VERIFY_ICON } from '../../components/verification/VerifyParts'
import { useLayoutMe } from '../../components/verification/useLayoutMe'
import { DRIVER_EXAMPLES } from '../../components/verification/demoData'
import { CHECK_ITEM_LABEL, bizFormat, dateTime } from '../../utils/format'

/*
 * 기사 인증 (/driver/verify, 로드맵 7장)
 * ① 본인인증 → ② 일하는 방식 선택 (서버가 내려준 workTypes 그대로) → ③ 번호 입력 (requiredItems 에 따라 칸 전환, prefill 로 미리 채움)
 * → 신청 → 항목별 결과. 거절되면 고쳐서 다시 신청.
 * PC(lg↑): 왼쪽 단계 3개 / 오른쪽 고정 판(신청 결과 · 신청 버튼 · 시연용 예시). 휴대폰: 위에서 아래로, 신청 버튼은 맨 아래 크게
 */
const EMPTY = { workType: null, phone: '', licenseNumber: '', licenseExpiryDate: '', freightCertificateNumber: '', businessNumber: '', carrierBusinessNumber: '' }
const orNull = (v) => (v === '' || v == null ? null : v)

export default function DriverVerifyPage() {
  const { reloadMe } = useLayoutMe()
  const [info, setInfo] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // fillForm: 처음 한 번만 prefill 로 입력칸을 채움 (다시 불러올 때는 입력 중인 값 유지)
  const applyInfo = (data, fillForm) => {
    setInfo(data)
    if (fillForm) {
      const p = data.prefill ?? {}
      setForm({
          workType: p.workType ?? null,
          phone: p.phone ?? '',
          licenseNumber: p.licenseNumber ?? '',
          licenseExpiryDate: p.licenseExpiryDate ?? '',
          freightCertificateNumber: p.freightCertificateNumber ?? '',
          businessNumber: bizFormat(p.businessNumber),
          carrierBusinessNumber: bizFormat(p.carrierBusinessNumber),
      })
    }
  }
  const load = async () => {
    try {
      const res = await getMyVerification()
      applyInfo(res.data, false)
    } catch (err) {
      setError(errorMessage(err))
    }
  }
  useEffect(() => {
    getMyVerification().then((res) => applyInfo(res.data, true)).catch((err) => setError(errorMessage(err)))
  }, [])

  const set = (name, value) => setForm((f) => ({ ...f, [name]: value }))
  const onChange = (e) => {
    const { name, value } = e.target
    set(name, name === 'businessNumber' || name === 'carrierBusinessNumber' ? bizFormat(value) : value)
  }

  const onPhoneVerified = async () => {
    await load()
    reloadMe()
  }

  const onFill = (ex) => {
    setResult(null)
    setForm((f) => ({
      ...f,
      workType: ex.workType,
      phone: info?.phoneVerified ? f.phone : ex.phone,
      licenseNumber: ex.licenseNumber,
      licenseExpiryDate: ex.licenseExpiryDate,
      freightCertificateNumber: ex.freightCertificateNumber,
      businessNumber: ex.businessNumber ?? '',
      carrierBusinessNumber: ex.carrierBusinessNumber ?? '',
    }))
  }

  const selected = info?.workTypes?.find((w) => w.key === form.workType)
  const needs = (item) => selected?.requiredItems.includes(item)

  const onSubmit = async (e) => {
    e.preventDefault()
    if (!selected) return setError('일하는 방식을 선택해 주세요.')
    setError('')
    setResult(null)
    setBusy(true)
    try {
      // 고른 방식의 requestedType · affiliationType 을 그대로 보냄 (개인은 affiliationType: null)
      const res = await applyDriverVerification({
        requestedType: selected.requestedType,
        affiliationType: selected.affiliationType ?? null,
        licenseNumber: form.licenseNumber.trim(),
        licenseExpiryDate: orNull(form.licenseExpiryDate),
        freightCertificateNumber: form.freightCertificateNumber.trim(),
        businessNumber: needs('BUSINESS') ? orNull(form.businessNumber) : null,
        carrierBusinessNumber: needs('CARRIER') ? orNull(form.carrierBusinessNumber) : null,
      })
      setResult(res.data)
      await load()
      if (res.data.status === 'APPROVED') reloadMe()
    } catch (err) {
      setError(errorMessage(err))
      if (err?.response?.status === 409) await load() // 이미 승인됨
    } finally {
      setBusy(false)
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  if (!info) return error ? <Alert>{error}</Alert> : <Loading />

  // 승인 완료
  if (info.verificationStatus === 'APPROVED') {
    const a = info.approved
    const label = info.workTypes?.find((w) => w.key === a?.workType)?.label
    return (
      <>
        <PageHead icon={<LineIcon d={VERIFY_ICON} />} tile="bg-emerald-100 text-emerald-700" group="내 정보" title="기사 인증" desc="인증이 끝났어요. 이제 차량을 등록하고 요청을 수락할 수 있어요." right={<VerifyBadge status="APPROVED" />} />
        <div className="max-w-[880px] space-y-5">
          <CheckResults result={result} />
          <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
              <h2 className="text-[17px] font-bold text-slate-900">인증 정보</h2>
              <p className="mt-0.5 text-[14px] text-slate-500">승인 뒤 일하는 방식 변경 · 운송사 이직은 아직 지원하지 않아요.</p>
            </div>
            <dl>
              <Row label="일하는 방식">{label}</Row>
              <Row label="소속 운송사">{a?.carrierName}</Row>
              <Row label="본인 사업체">{a?.businessName}</Row>
              <Row label="인증 시각"><span className="tabular-nums">{dateTime(info.verifiedAt)}</span></Row>
            </dl>
          </section>
          <Link to="/driver/vehicles" className={`flex h-12 items-center justify-center rounded-lg bg-indigo-700 text-[16px] font-semibold text-white hover:bg-indigo-800 sm:inline-flex sm:px-6 ${FOCUS}`}>차량 등록하러 가기</Link>
        </div>
      </>
    )
  }

  const phoneOk = info.phoneVerified

  const missing = !phoneOk ? '본인인증을 먼저 완료해 주세요.' : !selected ? '일하는 방식을 골라 주세요.' : null
  const submit = (
    <div>
      <Button type="submit" form="driver-verify" size="lg" className="h-14 w-full text-[17px]" disabled={busy || !phoneOk || !selected}>
        {busy ? '심사 중…' : '인증 신청하기'}
      </Button>
      {missing && <p className="mt-2 text-center text-[13px] text-slate-600">{missing}</p>}
    </div>
  )

  return (
    <>
      <PageHead icon={<LineIcon d={VERIFY_ICON} />} tile="bg-amber-100 text-amber-700" group="내 정보" title="기사 인증" desc="인증을 마쳐야 차량을 등록하고 요청을 수락할 수 있어요." right={<VerifyBadge status={info.verificationStatus} />} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <div className="space-y-5">
          {info.verificationStatus === 'REJECTED' && !result && (
            <Alert>
              <b className="font-semibold">지난 신청이 거절됐어요.</b> {info.rejectionReason}
              <span className="mt-1 block">입력값을 고치거나 일하는 방식을 바꿔 다시 신청해 주세요.</span>
            </Alert>
          )}
          {/* 휴대폰: 결과는 맨 위에 */}
          <div className="lg:hidden"><CheckResults result={result} /></div>
          <div aria-live="polite"><Alert>{error}</Alert></div>

          {/* ① 본인인증 */}
          <StepCard n={1} title="본인인증" done={phoneOk} desc={phoneOk ? null : '휴대폰으로 실명을 확인해요.'}>
            <PhoneVerify verified={phoneOk} phone={form.phone} onPhoneChange={(v) => set('phone', v)} onVerified={onPhoneVerified} />
          </StepCard>

          <form id="driver-verify" onSubmit={onSubmit} className="space-y-5">
            {/* ② 일하는 방식 */}
            <StepCard n={2} title="일하는 방식" done={!!selected} desc="방식에 따라 필요한 자격이 달라요.">
              <div role="radiogroup" aria-label="일하는 방식" className="grid gap-3 sm:grid-cols-2">
                {info.workTypes.map((w) => {
                  const on = w.key === form.workType
                  return (
                    <button key={w.key} type="button" role="radio" aria-checked={on} onClick={() => { set('workType', w.key); setResult(null) }}
                      className={`rounded-lg border p-4 text-left transition-colors motion-reduce:transition-none ${FOCUS} ${on ? 'border-indigo-600 bg-indigo-50/60 shadow-[inset_0_0_0_1px] shadow-indigo-600' : 'border-slate-300 bg-white hover:bg-slate-50'}`}>
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-[17px] font-bold text-slate-900">{w.label}</span>
                        <span className={`h-5 w-5 shrink-0 rounded-full border-2 ${on ? 'border-[6px] border-indigo-700' : 'border-slate-400'}`} aria-hidden="true" />
                      </span>
                      <span className="mt-1 block text-[14px] text-slate-600">{w.description}</span>
                      <span className="mt-2 block text-[13px] text-slate-500">
                        필요: {w.requiredItems.filter((i) => i !== 'IDENTITY').map((i) => CHECK_ITEM_LABEL[i]).join(' · ')}
                      </span>
                    </button>
                  )
                })}
              </div>
            </StepCard>

            {/* ③ 번호 입력 */}
            <StepCard n={3} title="자격 정보" desc={selected ? `${selected.label} 방식에 필요한 항목이에요.` : '일하는 방식을 먼저 골라 주세요.'}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="운전면허 번호" required>
                  <Input name="licenseNumber" big className="tabular-nums" value={form.licenseNumber} onChange={onChange} placeholder="11-23-456789-01" required />
                </Field>
                <Field label="면허 유효기간" required>
                  <Input name="licenseExpiryDate" big className="tabular-nums" type="date" value={form.licenseExpiryDate} onChange={onChange} required />
                </Field>
                <Field label="화물운송 종사자격 번호" required>
                  <Input name="freightCertificateNumber" big className="tabular-nums" value={form.freightCertificateNumber} onChange={onChange} placeholder="2024-001234" required />
                </Field>
                {needs('BUSINESS') && (
                  <Field label="본인 사업자등록번호" required hint={form.workType === 'JIIP' ? '지입 차주는 개인사업자여야 해요.' : '내 운송 사업체의 번호예요.'}>
                    <Input name="businessNumber" big className="tabular-nums" value={form.businessNumber} onChange={onChange} placeholder="000-00-00000" inputMode="numeric" required />
                  </Field>
                )}
                {needs('CARRIER') && (
                  <Field label="소속 운송사 사업자등록번호" required hint={form.workType === 'JIIP' ? '위·수탁 계약을 맺은 운송사예요.' : '직영으로 일하는 운송사예요.'}>
                    <Input name="carrierBusinessNumber" big className="tabular-nums" value={form.carrierBusinessNumber} onChange={onChange} placeholder="000-00-00000" inputMode="numeric" required />
                  </Field>
                )}
              </div>
            </StepCard>
          </form>

          {/* 휴대폰: 신청 버튼 · 예시는 맨 아래 */}
          <div className="space-y-5 lg:hidden">
            {submit}
            <DemoFill examples={DRIVER_EXAMPLES} onFill={onFill} />
          </div>
        </div>

        {/* PC: 오른쪽 고정 판 */}
        <aside className="hidden space-y-4 lg:sticky lg:top-8 lg:block">
          <CheckResults result={result} />
          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="text-[16px] font-bold text-slate-900">신청하기</h2>
            <ul className="mb-4 mt-3 space-y-2 text-[14px]">
              <Need ok={phoneOk} text="본인인증" />
              <Need ok={!!selected} text={selected ? `일하는 방식 · ${selected.label}` : '일하는 방식'} />
            </ul>
            {submit}
            <p className="mt-3 text-[13px] text-slate-500">신청하면 바로 자동 심사돼요. 거절돼도 고쳐서 다시 신청할 수 있어요.</p>
          </section>
          <DemoFill examples={DRIVER_EXAMPLES} onFill={onFill} />
        </aside>
      </div>
    </>
  )
}

/** 오른쪽 판의 준비 항목 한 줄 */
function Need({ ok, text }) {
  return (
    <li className="flex items-center gap-2">
      <span className={`h-2 w-2 rounded-full ${ok ? 'bg-emerald-500' : 'bg-slate-300'}`} aria-hidden="true" />
      <span className={ok ? 'text-slate-900' : 'text-slate-500'}><span className="sr-only">{ok ? '완료: ' : '남음: '}</span>{text}</span>
    </li>
  )
}
