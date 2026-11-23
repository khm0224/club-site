import { useEffect, useRef, useState } from 'react'
import { applyCompanyVerification, getMyVerification } from '../../api/verificationApi'
import { errorMessage } from '../../api/axios'
import { Alert, Loading } from '../../components/common/ui'
import { officeBtn } from '../../components/company/office'
import { Notice } from '../../components/company/OfficeParts'
import { ApprovedView, DemoFill, Headline, LineField, LineInput, PhoneVerify, PrimaryAction, ResultView, VerifyShell } from '../../components/verification/VerifyParts'
import { needsReverify, useLayoutMe } from '../../components/verification/useLayoutMe'
import { COMPANY_EXAMPLES, PERSONAL_EXAMPLES } from '../../components/verification/demoData'
import { bizFormat, dateTime } from '../../utils/format'

/*
 * 화주 인증 (/company/verify, 로드맵 7장)
 * - 회사 화주: ① 본인인증 → ② 사업자 인증 (사업자번호는 가입 값 · 읽기 전용, 대표자명 수정 가능, 개업일자 입력)
 * - 개인 화주: ① 본인인증만 (본인인증 = 승인)
 * 서버 응답의 requiredItems 에 BUSINESS 가 있으면 회사 화주
 * 본인확인 앱처럼 가운데 판 하나, 한 화면에 질문 하나. 회사 화주는 본인인증 끝나면 자동으로 ② 사업자 인증, 이미 했으면 ②부터
 * 거절되면 결과 화면 → [고쳐서 다시 신청]
 * 처음 불러오기가 실패하면 판 대신 오류 + [다시 불러오기]
 * 스크롤: 단계가 바뀔 때 · 결과 화면이 열릴 때만 맨 위로 (신청 실패 땐 오류가 보이는 자리 그대로). 움직임 줄이기면 바로
 * 포커스: 단계 전환은 VerifyShell 이 새 제목으로. 같은 단계 안에서 누른 버튼이 사라지면 shellRef.focusTitle()
 * 겉모양: 화주 사무용 (VerifyShell · DemoFill skin="office", 판 안 부품은 따라감). 지난 거절 · 본인인증 다시는 주의(주황) 안내, 오류는 Alert 그대로
 */
const scrollTop = () => {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
}

export default function CompanyVerifyPage() {
  const { me, reloadMe } = useLayoutMe()
  const [info, setInfo] = useState(null)
  const [phone, setPhone] = useState('')
  const [form, setForm] = useState({ representativeName: '', openDate: '' })
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState(0)
  const [showResult, setShowResult] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const [acted, setActed] = useState(false) // 이 화면에서 인증을 진행함 → 승인 화면으로 바뀌면 제목에 포커스
  const shellRef = useRef(null)
  const go = (n) => { setError(''); setShowResult(false); setStep(n); scrollTop() }

  // fillForm: 처음 한 번만 prefill 로 입력칸을 채움
  const applyInfo = (data, fillForm) => {
    setInfo(data)
    if (fillForm) {
      const p = data.prefill ?? {}
      setPhone(p.phone ?? '')
      setForm({ representativeName: p.representativeName ?? '', openDate: p.openDate ?? '' })
      setStep(data.phoneVerified && data.requiredItems?.includes('BUSINESS') ? 1 : 0)
    }
  }
  // 성공하면 true. 실패하면 오류를 남기고 false
  const load = async () => {
    try {
      const res = await getMyVerification()
      applyInfo(res.data, false)
      return true
    } catch (err) {
      setError(errorMessage(err))
      return false
    }
  }
  useEffect(() => {
    getMyVerification().then((res) => applyInfo(res.data, true)).catch((err) => setError(errorMessage(err)))
  }, [])

  // 처음 불러오기 다시: 오류를 비웠다가 실패하면 다시 채움 → 화면 읽기 프로그램이 오류를 다시 읽음
  const retry = async () => {
    setRetrying(true)
    setError('')
    try {
      const res = await getMyVerification()
      applyInfo(res.data, true)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setRetrying(false)
    }
  }

  // 본인인증이 끝나면 회사 화주는 바로 사업자 인증 단계로. 상태를 다시 못 불러오면 지금 단계에 오류를 남기고 그대로
  const onPhoneVerified = async () => {
    setActed(true)
    if (!(await load())) return
    reloadMe()
    if (info?.requiredItems?.includes('BUSINESS')) go(1)
  }

  const onFill = (ex) => {
    setResult(null)
    if (!info?.phoneVerified) setPhone(ex.phone)
    if (ex.openDate) setForm({ representativeName: ex.representativeName, openDate: ex.openDate })
    if (info?.phoneVerified && info?.requiredItems?.includes('BUSINESS')) go(1)
  }

  const onSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setResult(null)
    setBusy(true)
    setActed(true)
    try {
      const res = await applyCompanyVerification({
        openDate: form.openDate,
        representativeName: form.representativeName.trim() || null, // 비우면 가입 값 그대로
      })
      setResult(res.data)
      setShowResult(true)
      shellRef.current?.focusTitle() // 신청 버튼이 사라지므로 결과 제목으로
      scrollTop()
      await load()
      if (res.data.status === 'APPROVED') reloadMe()
    } catch (err) {
      setError(errorMessage(err))
      if (err?.response?.status === 409) await load()
    } finally {
      setBusy(false)
    }
  }

  if (!info) {
    if (!error && !retrying) return <Loading />
    return (
      <div className="mx-auto max-w-[600px]">
        <h1 className="sr-only">화주 인증</h1>
        <Alert live>{error}</Alert>
        <div className="mt-3">
          <button type="button" aria-busy={retrying || undefined} onClick={retrying ? undefined : retry} className={officeBtn('outline')}>{retrying ? '불러오는 중…' : '다시 불러오기'}</button>
        </div>
      </div>
    )
  }

  const isCompany = info.requiredItems?.includes('BUSINESS')
  const phoneOk = info.phoneVerified
  const approved = info.verificationStatus === 'APPROVED'

  const total = isCompany ? 2 : 1

  // 승인은 그대로인데 이름 · 연락처를 바꿔 본인인증만 풀림 (회사 화주) → 본인인증만 다시 (끝나면 아래 승인 화면으로 바뀜)
  if (needsReverify(info)) {
    return (
      <div className="mx-auto max-w-[600px]">
        <Notice tone="warn" role="status" className="mb-4"><b className="font-semibold">본인인증만 다시 하면 돼요.</b> 이름이나 연락처가 바뀌어서 풀렸어요. 회사 인증은 그대로예요.</Notice>
        <VerifyShell ref={shellRef} skin="office" group="본인인증" step={0} total={1}>
          <PhoneVerify verified={false} phone={phone} name={me?.name} onPhoneChange={setPhone} onVerified={onPhoneVerified} />
          {error && <div className="mt-4"><Alert>{error}</Alert></div>}
        </VerifyShell>
      </div>
    )
  }

  // 승인 완료
  if (approved) {
    return (
      <div className="mx-auto max-w-[600px]">
        <VerifyShell skin="office" group={isCompany ? '회사 인증' : '본인인증'} step={0} total={1} focusOnMount={acted}>
          <ApprovedView
            title={isCompany ? '회사 인증이 끝났어요' : '본인인증이 끝났어요'}
            rows={[
              ['사업자번호', isCompany ? bizFormat(info.prefill?.companyBusinessNumber) : null],
              ['대표자', isCompany ? info.prefill?.representativeName ?? '-' : null],
              ['인증 시각', dateTime(info.verifiedAt)],
            ]}
            action={<PrimaryAction to="/company/requests/new">운송 요청하러 가기</PrimaryAction>}
          />
        </VerifyShell>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-[600px]">
      {info.verificationStatus === 'REJECTED' && !result && (
        <Notice tone="warn" className="mb-4"><b className="font-semibold">지난 신청이 거절됐어요.</b> {info.rejectionReason}</Notice>
      )}

      <VerifyShell ref={shellRef} skin="office" group={isCompany ? '회사 인증' : '본인인증'} step={showResult ? 1 : step} total={total} onBack={!showResult && step > 0 ? () => go(0) : null}>
        {showResult && result?.status === 'REJECTED' ? (
          <ResultView result={result}>
            <PrimaryAction type="button" onClick={() => { go(1); shellRef.current?.focusTitle() }}>고쳐서 다시 신청하기</PrimaryAction>
          </ResultView>
        ) : step === 0 ? (
          <PhoneVerify verified={phoneOk} phone={phone} name={me?.name} onPhoneChange={setPhone} onVerified={onPhoneVerified}
            onNext={isCompany ? () => go(1) : null} nextLabel="다음 · 사업자 인증" />
        ) : (
          <form onSubmit={onSubmit}>
            <Headline title={'사업자 정보를\n확인할게요'} desc="국세청 진위확인처럼 사업자번호 · 대표자명 · 개업일자 세 가지가 모두 맞아야 해요." />
            <div className="space-y-5">
              <LineField label="사업자등록번호" hint="가입할 때 넣은 번호예요. 틀렸다면 새로 가입해 주세요.">
                <LineInput value={bizFormat(info.prefill?.companyBusinessNumber)} readOnly />
              </LineField>
              <LineField label="대표자명" hint="대표자가 아니어도 돼요 · 비우면 가입할 때 넣은 이름이 쓰여요.">
                <LineInput value={form.representativeName} onChange={(e) => setForm({ ...form, representativeName: e.target.value })} placeholder="홍길동" />
              </LineField>
              <LineField label="개업일자" required>
                <LineInput type="date" value={form.openDate} onChange={(e) => setForm({ ...form, openDate: e.target.value })} required />
              </LineField>
            </div>
            <div className="mt-6"><Alert live>{error}</Alert></div>
            <PrimaryAction type="submit" className="mt-4" busy={busy} disabled={!phoneOk}>{busy ? '확인 중…' : '사업자 인증 신청하기'}</PrimaryAction>
          </form>
        )}
        {step === 0 && !showResult && error && <div className="mt-4"><Alert>{error}</Alert></div>}
      </VerifyShell>

      <DemoFill skin="office" examples={isCompany ? COMPANY_EXAMPLES : PERSONAL_EXAMPLES} onFill={onFill} />
    </div>
  )
}
