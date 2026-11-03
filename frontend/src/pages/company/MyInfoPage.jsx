import { useEffect, useState } from 'react'
import { getMe } from '../../api/userApi'
import { errorMessage } from '../../api/axios'
import { Alert, Card, InfoRow, Loading, PageTitle } from '../../components/common/ui'
import { fullDate } from '../../utils/format'

// 회사 내 정보 (1차는 조회만)
export default function MyInfoPage() {
  const [me, setMe] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const load = async () => {
      try {
        const res = await getMe()
        setMe(res.data)
      } catch (err) {
        setError(errorMessage(err))
      }
    }
    load()
  }, [])

  if (!me) return error ? <Alert>{error}</Alert> : <Loading />
  const c = me.company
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
              <InfoRow label="사업자등록번호">{c.businessNumber}</InfoRow>
              <InfoRow label="대표자">{c.representativeName}</InfoRow>
              <InfoRow label="전화번호">{c.phone}</InfoRow>
              <InfoRow label="주소">{c.address}</InfoRow>
            </div>
          ) : <p className="text-sm text-slate-500">소속 회사 정보가 없습니다.</p>}
        </Card>
      </div>
    </>
  )
}
