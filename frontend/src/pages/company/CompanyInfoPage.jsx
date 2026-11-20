import { Alert, Button, InfoRow, LineIcon, Loading, PageHead } from '../../components/common/ui'
import { useLayoutMe } from '../../components/verification/useLayoutMe'
import { bizFormat } from '../../utils/format'

export default function CompanyInfoPage() {
  const { me, reloadMe } = useLayoutMe()
  const company = me?.company
  return (
    <>
      <PageHead group="회사" title="회사 정보" desc="소속 회사의 사업자 정보를 확인해요."
        icon={<LineIcon d="M4 21V3h12v18M16 9h4v12M2 21h20M8 7h4M8 11h4M8 15h4" />} />
      {me === undefined ? <Loading /> : me === null ? (
        <><Alert>회사 정보를 불러오지 못했어요.</Alert><Button onClick={reloadMe}>다시 불러오기</Button></>
      ) : !company ? <Alert>현재 소속된 회사가 없어요.</Alert> : (
        <section aria-label="회사 사업자 정보" className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <dl>
            <InfoRow w={180} label="회사명">{company.companyName || '-'}</InfoRow>
            <InfoRow w={180} label="사업자등록번호">{bizFormat(company.businessNumber) || '-'}</InfoRow>
            <InfoRow w={180} label="대표자">{company.representativeName || '-'}</InfoRow>
            <InfoRow w={180} label="전화번호">{company.phone || '-'}</InfoRow>
            <InfoRow w={180} label="주소">{company.address || '-'}</InfoRow>
          </dl>
          <p className="border-t border-slate-100 px-6 py-4 text-sm text-slate-600">회사 정보를 바꿔야 하면 고객센터로 연락해 주세요.</p>
        </section>
      )}
    </>
  )
}
