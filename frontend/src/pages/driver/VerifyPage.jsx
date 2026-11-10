import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { applyDriverVerification, getMyVerification } from '../../api/verificationApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, FOCUS, Loading } from '../../components/common/ui'
import { ApprovedView, DemoFill, Headline, LineField, LineInput, PhoneVerify, PrimaryAction, ResultView, VerifyShell } from '../../components/verification/VerifyParts'
import { needsReverify, useLayoutMe } from '../../components/verification/useLayoutMe'
import { DRIVER_EXAMPLES } from '../../components/verification/demoData'
import { CHECK_ITEM_LABEL, bizFormat, dateTime, orNull } from '../../utils/format'

/*
 * 기사 인증 (/driver/verify, 로드맵 7장) — 본인확인 앱처럼 가운데 판 하나, 한 화면에 질문 하나
 * ① 본인인증(번호 → 6칸 인증번호) → 자동으로 ② 일하는 방식 → ③ 자격 정보 → [인증 신청하기] → 결과 화면
 * - 판 머리의 [이전]으로 앞 단계로. 이미 본인인증한 계정은 ②부터 시작
 * - 거절되면 결과 화면 → [고쳐서 다시 신청](③) 또는 [방식 바꾸기](②)
 * - 시연용 예시 채우기는 판 아래에 작게
 * 데이터: getMyVerification() / applyDriverVerification(body) 그대로 (보내는 값 같음)
 */
const EMPTY = { workType: null, phone: '', licenseNumber: '', licenseExpiryDate: '', freightCertificateNumber: '', businessNumber: '', carrierBusinessNumber: '' }

export default function DriverVerifyPage() {
  const { reloadMe } = useLayoutMe()
  const [info, setInfo] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [step, setStep] = useState(0)
  const [result, setResult] = useState(null)
  const [showResult, setShowResult] = useState(false) // 거절 결과 화면을 보는 중
  const { me } = useLayoutMe()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // fillForm: 처음 한 번만 prefill 로 입력칸을 채우고 시작 단계를 정함 (다시 불러올 때는 입력 중인 값 · 단계 유지)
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
      setStep(data.phoneVerified ? 1 : 0)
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
  const go = (n) => { setError(''); setShowResult(false); setStep(n); window.scrollTo({ top: 0, behavior: 'smooth' }) }

  // 본인인증이 끝나면 바로 다음 단계로
  const onPhoneVerified = async () => {
    await load()
    reloadMe()
    go(1)
  }

  // 시연용 예시: 값을 채우고, 본인인증이 끝났으면 자격 정보 단계로 바로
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
    go(info?.phoneVerified ? 2 : 0)
  }

  const selected = info?.workTypes?.find((w) => w.key === form.workType)
  const needs = (item) => selected?.requiredItems.includes(item)

  const onSubmit = async (e) => {
    e.preventDefault()
    if (!selected) return go(1)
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
      setShowResult(true)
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

  // 승인은 그대로인데 이름 · 연락처를 바꿔 본인인증만 풀림 → 본인인증만 다시 (끝나면 아래 승인 화면으로 바뀜)
  if (needsReverify(info)) {
    return (
      <div className="mx-auto max-w-[600px]">
        <div className="mb-4"><Alert type="info"><b className="font-semibold">본인인증만 다시 하면 돼요.</b> 이름이나 연락처가 바뀌어서 풀렸어요. 기사 인증(면허 · 소속)은 그대로예요.</Alert></div>
        <VerifyShell group="본인인증" step={0} total={1}>
          <PhoneVerify verified={false} phone={form.phone} name={me?.name} onPhoneChange={(v) => set('phone', v)} onVerified={onPhoneVerified} />
          {error && <div className="mt-4"><Alert>{error}</Alert></div>}
        </VerifyShell>
      </div>
    )
  }

  // 승인 완료
  if (info.verificationStatus === 'APPROVED') {
    const a = info.approved
    const label = info.workTypes?.find((w) => w.key === a?.workType)?.label
    return (
      <div className="mx-auto max-w-[600px]">
        <VerifyShell group="기사 인증" step={0} total={1}>
          <ApprovedView
            title={'기사 인증이 끝났어요'}
            rows={[['일하는 방식', label], ['소속 운송사', a?.carrierName], ['본인 사업체', a?.businessName], ['인증 시각', dateTime(info.verifiedAt)]]}
            action={
              <>
                <Link to="/driver/vehicles" className={`mt-8 flex h-14 w-full items-center justify-center rounded-lg bg-indigo-700 text-[17px] font-bold text-white hover:bg-indigo-800 ${FOCUS}`}>차량 등록하러 가기</Link>
                <p className="mt-3 text-center text-[13px] text-slate-500">승인 뒤 일하는 방식 변경 · 운송사 이직은 아직 지원하지 않아요.</p>
              </>
            }
          />
        </VerifyShell>
      </div>
    )
  }

  const phoneOk = info.phoneVerified
  const view = step === 2 && !selected ? 1 : step // ③인데 고른 방식이 없으면 ②로
  const back = showResult ? null : view > 0 ? () => go(view - 1) : null

  return (
    <div className="mx-auto max-w-[600px]">
      {info.verificationStatus === 'REJECTED' && !result && (
        <div className="mb-4"><Alert><b className="font-semibold">지난 신청이 거절됐어요.</b> {info.rejectionReason}</Alert></div>
      )}

      <VerifyShell group="기사 인증" step={showResult ? 2 : view} total={3} onBack={back}>
        {/* 거절 결과 */}
        {showResult && result?.status === 'REJECTED' ? (
          <ResultView result={result}>
            <PrimaryAction type="button" onClick={() => go(2)}>고쳐서 다시 신청하기</PrimaryAction>
            <Button type="button" variant="ghost" size="lg" className="mt-2 w-full" onClick={() => go(1)}>일하는 방식 바꾸기</Button>
          </ResultView>
        ) : view === 0 ? (
          /* ① 본인인증 */
          <PhoneVerify verified={phoneOk} phone={form.phone} name={me?.name} onPhoneChange={(v) => set('phone', v)} onVerified={onPhoneVerified} onNext={() => go(1)} />
        ) : view === 1 ? (
          /* ② 일하는 방식 */
          <>
            <Headline title={'어떤 방식으로\n일하고 계세요?'} desc="방식에 따라 확인하는 자격이 달라요. 거절되면 다른 방식으로 다시 신청할 수 있어요." />
            <div role="radiogroup" aria-label="일하는 방식" className="space-y-3">
              {info.workTypes.map((w) => {
                const on = w.key === form.workType
                return (
                  <button key={w.key} type="button" role="radio" aria-checked={on} onClick={() => { set('workType', w.key); setResult(null) }}
                    className={`flex w-full items-center gap-4 rounded-xl border-2 px-5 py-4 text-left transition-colors motion-reduce:transition-none ${FOCUS} ${on ? 'border-indigo-600 bg-indigo-50/50' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[18px] font-bold text-slate-900">{w.label}</span>
                      <span className="mt-0.5 block text-[14px] text-slate-600">{w.description}</span>
                      <span className="mt-1.5 block text-[13px] text-slate-500">확인: {w.requiredItems.filter((i) => i !== 'IDENTITY').map((i) => CHECK_ITEM_LABEL[i]).join(' · ')}</span>
                    </span>
                    <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 ${on ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300'}`} aria-hidden="true">
                      {on && <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l4 4 10-10" /></svg>}
                    </span>
                  </button>
                )
              })}
            </div>
            <PrimaryAction type="button" onClick={() => go(2)} disabled={!selected}>다음</PrimaryAction>
          </>
        ) : selected ? (
          /* ③ 자격 정보 → 신청 */
          <form onSubmit={onSubmit}>
            <Headline title={`${selected.label} 기사 자격을\n확인할게요`} desc="면허증 · 자격증에 적힌 번호 그대로 넣어 주세요. 신청하면 바로 자동 심사돼요." />
            <div className="space-y-7">
              <LineField label="운전면허 번호">
                <LineInput name="licenseNumber" value={form.licenseNumber} onChange={onChange} placeholder="11-23-456789-01" required autoFocus />
              </LineField>
              <LineField label="면허 유효기간">
                <LineInput name="licenseExpiryDate" type="date" value={form.licenseExpiryDate} onChange={onChange} required />
              </LineField>
              <LineField label="화물운송 종사자격 번호">
                <LineInput name="freightCertificateNumber" value={form.freightCertificateNumber} onChange={onChange} placeholder="2024-001234" required />
              </LineField>
              {needs('BUSINESS') && (
                <LineField label="본인 사업자등록번호" hint={form.workType === 'JIIP' ? '지입 차주는 개인사업자여야 해요.' : '내 운송 사업체의 번호예요.'}>
                  <LineInput name="businessNumber" value={form.businessNumber} onChange={onChange} placeholder="000-00-00000" inputMode="numeric" required />
                </LineField>
              )}
              {needs('CARRIER') && (
                <LineField label="소속 운송사 사업자등록번호" hint={form.workType === 'JIIP' ? '위·수탁 계약을 맺은 운송사예요.' : '직영으로 일하는 운송사예요.'}>
                  <LineInput name="carrierBusinessNumber" value={form.carrierBusinessNumber} onChange={onChange} placeholder="000-00-00000" inputMode="numeric" required />
                </LineField>
              )}
            </div>
            <div className="mt-6" aria-live="polite"><Alert>{error}</Alert></div>
            <PrimaryAction type="submit" className="mt-4" disabled={busy}>{busy ? '심사 중…' : '인증 신청하기'}</PrimaryAction>
          </form>
        ) : null}
        {view !== 2 && !showResult && error && <div className="mt-4"><Alert>{error}</Alert></div>}
      </VerifyShell>

      <DemoFill examples={DRIVER_EXAMPLES} onFill={onFill} />
    </div>
  )
}
