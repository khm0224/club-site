import { Link } from 'react-router-dom'
import { Loading } from '../../components/common/ui'
import { useLayoutMe } from '../../components/verification/useLayoutMe'
import { CARD, ENTER, enterDelay, officeBtn } from '../../components/company/office'
import { BlockedNotice, LabelValueList, Notice, OfficeHead } from '../../components/company/OfficeParts'
import { bizFormat } from '../../utils/format'

/*
 * 화주: 회사 정보 (/company/info) — 사무용 겉모양
 * 틀(CompanyLayout)이 불러 둔 me.company 를 읽기만 함. 불러오기 실패면 [다시 불러오기](reloadMe)
 * 판 아래: 고객센터 안내 + 관련 화면 바로가기 (인증 정보 · 회사 차량). 새 데이터는 없음
 */
export default function CompanyInfoPage() {
  const { me, reloadMe } = useLayoutMe()
  const company = me?.company
  return (
    <>
      <OfficeHead title="회사 정보" desc="소속 회사의 사업자 정보를 확인해요." className={ENTER} style={enterDelay(0)} />
      <div className={`mt-5 ${ENTER}`} style={enterDelay(1)}>
        {me === undefined ? <Loading /> : me === null ? (
          <BlockedNotice message="회사 정보를 불러오지 못했어요." onRetry={reloadMe} />
        ) : !company ? <Notice tone="warn">현재 소속된 회사가 없어요.</Notice> : (
          <section aria-labelledby="company-info-h" className={`max-w-3xl ${CARD}`}>
            <h2 id="company-info-h" className="px-5 pt-4 text-[16px] font-bold leading-6 text-gray-900 sm:px-6">사업자 정보</h2>
            <LabelValueList className="px-5 sm:px-6" rows={[
              ['회사명', company.companyName || '-'],
              ['사업자등록번호', <span key="b" className="tabular-nums">{bizFormat(company.businessNumber) || '-'}</span>],
              ['대표자', company.representativeName || '-'],
              ['전화번호', <span key="p" className="tabular-nums">{company.phone || '-'}</span>],
              ['주소', company.address || '-'],
            ]} />
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-gray-200 px-5 py-4 sm:px-6">
              <Notice>회사 정보를 바꿔야 하면 고객센터로 연락해 주세요.</Notice>
              <nav aria-label="관련 화면" className="flex flex-wrap gap-2">
                <Link to="/company/verify" className={officeBtn('outline')}>인증 정보 보기</Link>
                <Link to="/company/vehicles" className={officeBtn('outline')}>회사 차량 관리</Link>
              </nav>
            </div>
          </section>
        )}
      </div>
    </>
  )
}
