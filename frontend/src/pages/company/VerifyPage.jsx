import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { applyCompanyVerification, getMyVerification } from '../../api/verificationApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, Card, Field, Input, InfoRow, Loading, PageTitle, VerifyBadge } from '../../components/common/ui'
import { CheckResults, DemoFill, PhoneVerify, StepHead } from '../../components/verification/VerifyParts'
import { useLayoutMe } from '../../components/verification/useLayoutMe'
import { COMPANY_EXAMPLES, PERSONAL_EXAMPLES } from '../../components/verification/demoData'
import { bizFormat, dateTime } from '../../utils/format'

/*
 * 화주 인증 (/company/verify, 로드맵 7장)
 * - 회사 화주: ① 본인인증 → ② 사업자 인증 (사업자번호는 가입 값 · 읽기 전용, 대표자명 수정 가능, 개업일자 입력)
 * - 개인 화주: ① 본인인증만 (본인인증 = 승인)
 * 서버 응답의 requiredItems 에 BUSINESS 가 있으면 회사 화주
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

  return (
    <>
      <PageTitle
        title={isCompany ? '회사 인증' : '본인인증'}
        desc={isCompany ? '본인인증과 사업자 인증을 마쳐야 운송 요청을 등록할 수 있어요.' : '개인 화주는 본인인증만 마치면 운송 요청을 등록할 수 있어요.'}
        right={<VerifyBadge status={info.verificationStatus} />}
      />

      <div className="max-w-3xl space-y-5">
        {info.verificationStatus === 'REJECTED' && !result && (
          <Alert>
            <b className="font-semibold">지난 신청이 거절됐어요.</b> {info.rejectionReason}
          </Alert>
        )}
        <CheckResults result={result} />
        <div aria-live="polite"><Alert>{error}</Alert></div>

        {approved ? (
          <Card>
            <h2 className="mb-2 font-bold">인증 정보</h2>
            <div className="divide-y divide-slate-100">
              <InfoRow label="상태"><VerifyBadge status="APPROVED" /></InfoRow>
              {isCompany && <InfoRow label="사업자등록번호">{bizFormat(info.prefill?.companyBusinessNumber)}</InfoRow>}
              {isCompany && <InfoRow label="대표자">{info.prefill?.representativeName}</InfoRow>}
              <InfoRow label="인증 시각">{dateTime(info.verifiedAt)}</InfoRow>
            </div>
            <Link to="/company/requests/new" className="mt-4 inline-flex h-11 items-center rounded-lg bg-indigo-700 px-5 text-sm font-semibold text-white hover:bg-indigo-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2">
              운송 요청 등록하기
            </Link>
          </Card>
        ) : (
          <>
            <DemoFill examples={isCompany ? COMPANY_EXAMPLES : PERSONAL_EXAMPLES} onFill={onFill} />

            {/* ① 본인인증 */}
            <Card className="sm:p-6">
              <StepHead n={1} title="본인인증" done={phoneOk} desc={phoneOk ? null : '휴대폰으로 실명을 확인해요.'} />
              <PhoneVerify verified={phoneOk} phone={phone} onPhoneChange={setPhone} onVerified={onPhoneVerified} />
            </Card>

            {/* ② 사업자 인증 (회사 화주만) */}
            {isCompany && (
              <Card className="sm:p-6">
                <StepHead n={2} title="사업자 인증" desc="국세청 진위확인처럼 사업자번호 · 대표자명 · 개업일자 세 가지가 모두 맞아야 해요." />
                <form onSubmit={onSubmit} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="사업자등록번호" hint="가입할 때 입력한 번호예요. 틀렸다면 새로 가입해 주세요.">
                      <Input value={bizFormat(info.prefill?.companyBusinessNumber)} readOnly disabled />
                    </Field>
                    <Field label="대표자명" hint="신청하는 분이 대표자가 아니어도 돼요.">
                      <Input value={form.representativeName} onChange={(e) => setForm({ ...form, representativeName: e.target.value })} />
                    </Field>
                    <Field label="개업일자" required>
                      <Input type="date" value={form.openDate} onChange={(e) => setForm({ ...form, openDate: e.target.value })} required />
                    </Field>
                  </div>
                  <Button type="submit" size="lg" className="w-full" disabled={busy || !phoneOk}>{busy ? '확인 중…' : '사업자 인증 신청'}</Button>
                  {!phoneOk && <p className="text-center text-[13px] text-slate-600">본인인증을 먼저 완료해 주세요.</p>}
                </form>
              </Card>
            )}
          </>
        )}
      </div>
    </>
  )
}
