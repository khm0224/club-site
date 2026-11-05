import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { applyCompanyVerification, getMyVerification } from '../../api/verificationApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, Field, FOCUS, Input, LineIcon, Loading, PageHead, VerifyBadge } from '../../components/common/ui'
import { CheckResults, DemoFill, PhoneVerify, Row, StepCard, VERIFY_ICON } from '../../components/verification/VerifyParts'
import { useLayoutMe } from '../../components/verification/useLayoutMe'
import { COMPANY_EXAMPLES, PERSONAL_EXAMPLES } from '../../components/verification/demoData'
import { bizFormat, dateTime } from '../../utils/format'

/*
 * 화주 인증 (/company/verify, 로드맵 7장)
 * - 회사 화주: ① 본인인증 → ② 사업자 인증 (사업자번호는 가입 값 · 읽기 전용, 대표자명 수정 가능, 개업일자 입력)
 * - 개인 화주: ① 본인인증만 (본인인증 = 승인)
 * 서버 응답의 requiredItems 에 BUSINESS 가 있으면 회사 화주
 * PC: 왼쪽 단계 판 / 오른쪽 신청 결과 · 시연용 예시 (화주는 사무실 PC라 넓게)
 */
export default function CompanyVerifyPage() {
  const { reloadMe } = useLayoutMe()
  const [info, setInfo] = useState(null)
  const [phone, setPhone] = useState('')
  const [form, setForm] = useState({ representativeName: '', openDate: '' })
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // fillForm: 처음 한 번만 prefill 로 입력칸을 채움
  const applyInfo = (data, fillForm) => {
    setInfo(data)
    if (fillForm) {
      const p = data.prefill ?? {}
      setPhone(p.phone ?? '')
      setForm({ representativeName: p.representativeName ?? '', openDate: p.openDate ?? '' })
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

  const onPhoneVerified = async () => {
    await load()
    reloadMe()
  }

  const onFill = (ex) => {
    setResult(null)
    if (!info?.phoneVerified) setPhone(ex.phone)
    if (ex.openDate) setForm({ representativeName: ex.representativeName, openDate: ex.openDate })
  }

  const onSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setResult(null)
    setBusy(true)
    try {
      const res = await applyCompanyVerification({
        openDate: form.openDate,
        representativeName: form.representativeName.trim() || null, // 비우면 가입 값 그대로
      })
      setResult(res.data)
      await load()
      if (res.data.status === 'APPROVED') reloadMe()
    } catch (err) {
      setError(errorMessage(err))
      if (err?.response?.status === 409) await load()
    } finally {
      setBusy(false)
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  if (!info) return error ? <Alert>{error}</Alert> : <Loading />

  const isCompany = info.requiredItems?.includes('BUSINESS')
  const phoneOk = info.phoneVerified
  const approved = info.verificationStatus === 'APPROVED'

  const tile = approved ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'

  return (
    <>
      <PageHead
        icon={<LineIcon d={VERIFY_ICON} />}
        tile={tile}
        group="계정"
        title={isCompany ? '회사 인증' : '본인인증'}
        desc={approved ? '인증이 끝났어요. 운송 요청을 등록할 수 있어요.' : isCompany ? '본인인증과 사업자 인증을 마쳐야 운송 요청을 등록할 수 있어요.' : '개인 화주는 본인인증만 마치면 운송 요청을 등록할 수 있어요.'}
        right={<VerifyBadge status={info.verificationStatus} />}
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        <div className="space-y-5">
          {info.verificationStatus === 'REJECTED' && !result && (
            <Alert>
              <b className="font-semibold">지난 신청이 거절됐어요.</b> {info.rejectionReason}
            </Alert>
          )}
          <div className="lg:hidden"><CheckResults result={result} /></div>
          <div aria-live="polite"><Alert>{error}</Alert></div>

          {approved ? (
            <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
              <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
                <div>
                  <h2 className="text-[17px] font-bold text-slate-900">인증 정보</h2>
                  <p className="mt-0.5 text-[14px] text-slate-500">인증을 마쳐서 운송 요청을 등록할 수 있어요.</p>
                </div>
                <Link to="/company/requests/new" className={`inline-flex h-10 shrink-0 items-center rounded-lg bg-indigo-700 px-4 text-[14px] font-semibold text-white hover:bg-indigo-800 ${FOCUS}`}>
                  운송 요청하기
                </Link>
              </div>
              <dl>
                <Row label="상태"><VerifyBadge status="APPROVED" /></Row>
                {isCompany && <Row label="사업자등록번호"><span className="tabular-nums">{bizFormat(info.prefill?.companyBusinessNumber)}</span></Row>}
                {isCompany && <Row label="대표자">{info.prefill?.representativeName}</Row>}
                <Row label="인증 시각"><span className="tabular-nums">{dateTime(info.verifiedAt)}</span></Row>
              </dl>
            </section>
          ) : (
            <>
              {/* ① 본인인증 */}
              <StepCard n={1} title="본인인증" done={phoneOk} desc={phoneOk ? null : '휴대폰으로 실명을 확인해요.'}>
                <PhoneVerify verified={phoneOk} phone={phone} onPhoneChange={setPhone} onVerified={onPhoneVerified} />
              </StepCard>

              {/* ② 사업자 인증 (회사 화주만) */}
              {isCompany && (
                <StepCard n={2} title="사업자 인증" desc="국세청 진위확인처럼 사업자번호 · 대표자명 · 개업일자 세 가지가 모두 맞아야 해요.">
                  <form onSubmit={onSubmit} className="space-y-5">
                    <div className="grid gap-4 sm:grid-cols-3">
                      <Field label="사업자등록번호" hint="가입할 때 넣은 번호예요. 틀렸다면 새로 가입해 주세요.">
                        <Input className="tabular-nums" value={bizFormat(info.prefill?.companyBusinessNumber)} readOnly disabled />
                      </Field>
                      <Field label="대표자명" hint="신청하는 분이 대표자가 아니어도 돼요.">
                        <Input value={form.representativeName} onChange={(e) => setForm({ ...form, representativeName: e.target.value })} />
                      </Field>
                      <Field label="개업일자" required>
                        <Input type="date" className="tabular-nums" value={form.openDate} onChange={(e) => setForm({ ...form, openDate: e.target.value })} required />
                      </Field>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4">
                      {!phoneOk && <p className="text-[13px] text-slate-600">본인인증을 먼저 완료해 주세요.</p>}
                      <Button type="submit" size="lg" className="px-6" disabled={busy || !phoneOk}>{busy ? '확인 중…' : '사업자 인증 신청'}</Button>
                    </div>
                  </form>
                </StepCard>
              )}
              <div className="lg:hidden"><DemoFill examples={isCompany ? COMPANY_EXAMPLES : PERSONAL_EXAMPLES} onFill={onFill} /></div>
            </>
          )}
        </div>

        {/* PC 오른쪽: 신청 결과 · 시연용 예시 */}
        <aside className="hidden space-y-4 lg:sticky lg:top-8 lg:block">
          <CheckResults result={result} />
          {!approved && (
            <>
              <section className="rounded-lg border border-slate-200 bg-white p-5">
                <h2 className="text-[16px] font-bold text-slate-900">필요한 것</h2>
                <ul className="mt-3 space-y-2 text-[14px]">
                  <Need ok={phoneOk} text="본인인증 (휴대폰)" />
                  {isCompany && <Need ok={false} text="사업자 인증 (번호 · 대표자명 · 개업일자)" />}
                </ul>
                <p className="mt-3 text-[13px] text-slate-500">신청하면 바로 자동 심사돼요.</p>
              </section>
              <DemoFill examples={isCompany ? COMPANY_EXAMPLES : PERSONAL_EXAMPLES} onFill={onFill} />
            </>
          )}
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
