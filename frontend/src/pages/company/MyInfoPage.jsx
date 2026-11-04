import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getMe } from '../../api/userApi'
import { getMyVerification } from '../../api/verificationApi'
import { errorMessage } from '../../api/axios'
import { Alert, Card, InfoRow, Loading, PageTitle, VerifyBadge } from '../../components/common/ui'
import { bizFormat, dateTime, fullDate } from '../../utils/format'

// 회사 내 정보 (1차는 조회만)
export default function MyInfoPage() {
  const [me, setMe] = useState(null)
  const [verification, setVerification] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const load = async () => {
      try {
        const [res, verifyRes] = await Promise.all([getMe(), getMyVerification()])
        setMe(res.data)
        setVerification(verifyRes.data)
      } catch (err) {
        setError(errorMessage(err))
      }
    }
    load()
  }, [])

  if (!me) return error ? <Alert>{error}</Alert> : <Loading />
  const c = me.company
  const approved = me.verificationStatus === 'APPROVED'
  return (
    <>
      <PageTitle title="내 정보" desc="정보 수정은 2차에 추가됩니다." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="mb-2 font-bold">담당자</h2>
          <div className="divide-y divide-slate-100">
            <InfoRow label="이름">{me.name}</InfoRow>
            <InfoRow label="이메일">{me.email}</InfoRow>
            <InfoRow label="연락처">{me.phone}</InfoRow>
            <InfoRow label="가입일">{fullDate(me.createdAt)}</InfoRow>
          </div>
        </Card>
        <Card>
          <h2 className="mb-2 font-bold">회사</h2>
          {c ? (
            <div className="divide-y divide-slate-100">
              <InfoRow label="회사명">{c.companyName}</InfoRow>
              <InfoRow label="사업자등록번호">{bizFormat(c.businessNumber)}</InfoRow>
              <InfoRow label="대표자">{c.representativeName}</InfoRow>
              <InfoRow label="전화번호">{c.phone}</InfoRow>
              <InfoRow label="주소">{c.address}</InfoRow>
            </div>
          ) : <p className="text-sm text-slate-500">개인 화주 계정이에요. 소속 회사가 없습니다.</p>}
        </Card>
        <Card>
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="font-bold">인증</h2>
            <Link to="/company/verify" className="rounded text-sm font-semibold text-indigo-700 underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600">{approved ? '인증 정보' : '인증하기'}</Link>
          </div>
          <div className="divide-y divide-slate-100">
            <InfoRow label="상태"><VerifyBadge status={me.verificationStatus} /></InfoRow>
            <InfoRow label="본인인증">{me.phoneVerified ? '완료' : '미완료'}</InfoRow>
            {c && <InfoRow label="사업자 인증">{approved ? '완료' : '미완료'}</InfoRow>}
            {approved && <InfoRow label="인증 시각">{dateTime(verification?.verifiedAt)}</InfoRow>}
            {verification?.verificationStatus === 'REJECTED' && <InfoRow label="거절 사유">{verification.rejectionReason}</InfoRow>}
          </div>
        </Card>
      </div>
    </>
  )
}
