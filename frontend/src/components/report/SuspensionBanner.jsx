import { Link } from 'react-router-dom'
import { dateTime } from '../../utils/format'
import { ConsoleBand, OfficeBand } from '../verification/VerifyParts'
import { officeBtn } from '../company/office'

/*
 * 일시 정지 중 맨 위 안내 띠 (3차 C1, D-19). 막히는 것은 "새 일"뿐이고 하던 운송 · 정산은 그대로라는 것을 같이 말해서
 * 운송 도중에 멈춘 줄 알고 놀라지 않게. role 에 따라 막히는 일을 구체적으로 적음
 * skin="office": 화주 사무용 띠 (옅은 빨강 판 + 경고 아이콘 + 빨강 테두리 단추, VerifyParts OfficeBand) 그대로
 * 기본(기사, D-04 · D-19): 한 줄 띠 (VerifyParts ConsoleBand, 빨강 막대) — "일시 정지 중이에요 · 끝 시각까지. 새 지원 · 수락만 막히고 하던 운송 · 정산은 그대로예요"
 */
const WHAT = {
  COMPANY: '새 운송 요청 · 정기 배송 만들기 · 지원자 선정',
  DRIVER: '공고 지원 · 배차 수락 · 정기 제안 수락',
}
const WARN = 'M12 9v4M12 17v.01M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z'

export default function SuspensionBanner({ suspension, role, to, skin = 'default' }) {
  if (skin === 'office') {
    return (
      <OfficeBand tone="red" icon={WARN} title={<>일시 정지 중이에요 · {dateTime(suspension.endsAt)}까지</>} desc={<>{WHAT[role] ?? '새 일'}을 할 수 없어요. 하던 운송과 정산은 그대로 할 수 있어요.</>}>
        <Link to={to} className={`${officeBtn('danger', 'md')} w-full sm:w-auto`}>사유 · 이의 제기 보기</Link>
      </OfficeBand>
    )
  }
  return (
    <ConsoleBand tone="red" to={to} action="사유 · 이의 제기 보기">
      일시 정지 중이에요 · {dateTime(suspension.endsAt)}까지. 새 지원 · 수락만 막히고 하던 운송 · 정산은 그대로예요
    </ConsoleBand>
  )
}
