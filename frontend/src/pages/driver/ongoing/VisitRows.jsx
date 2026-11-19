import { num, packagingCountUnit } from '../../../utils/format'
import { BTN_SECONDARY } from '../trip-row/tripStyle'
import { Icon } from '../../../components/common/consoleIcons'
import { cargoLine, isRound, t, visitWord } from './trip'

/*
 * ▾ 지점 N곳 안: 지점마다 한 줄 (VisitItem)
 * 역할 색: 상차 blue-700 · 하차 red-700 · 나머지 neutral-900 / 상태: 완료 green-700 · 지금 blue-700 · 예정 neutral-600
 * 지금 지점 = blue-50 바탕 + 왼쪽 6px 검은 띠. 끝나지 않은 지점에만 48px [전화]
 * 출발 전(지점 실행이 아직 없음): AssignmentResponse 로 상차지 · 하차지 두 곳만
 */
const ROLE_TONE = { PICKUP: 'text-blue-700', DELIVERY: 'text-red-700' }

function Row({ role, word, cur, status, statusTone, address, detail, contact, phone, phoneLabel, cargo, memo }) {
  return (
    <li aria-current={cur ? 'step' : undefined}
      className={`grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 border py-3 pr-3.5 ${cur ? 'border-neutral-900 bg-blue-50 pl-5 shadow-[inset_6px_0_0_#171717]' : 'border-neutral-300 bg-neutral-100 pl-3.5'}`}>
      <div className="min-w-0">
        <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <span className={`text-[17px] font-black leading-6 ${ROLE_TONE[role] ?? 'text-neutral-900'}`}>{word}</span>
          {status && <span className={`text-[15px] font-black leading-5 tabular-nums ${statusTone}`}>{status}</span>}
        </p>
        <p className="mt-0.5 break-words text-[17px] font-extrabold leading-6 text-neutral-900">{address ?? '-'}{detail ? ` ${detail}` : ''}</p>
        {contact && <p className="mt-0.5 break-words text-[16px] font-bold leading-6 tabular-nums text-neutral-700">{contact}</p>}
        {cargo?.length > 0 && (
          <ul className="mt-1 space-y-0.5 text-[15px] font-extrabold leading-[22px] text-neutral-800">
            {cargo.map((c) => (
              <li key={`${c.cargoItemId}-${c.operationType}`}>
                {cargoLine(c)}
                {c.doneQuantity != null && <span className="font-bold text-neutral-600"> → 실제 {num(c.doneQuantity)} {packagingCountUnit(c.quantityUnit)} · {num(c.doneWeightKg, 'kg')}</span>}
              </li>
            ))}
          </ul>
        )}
        {memo && <p className="mt-1 break-words text-[15px] font-bold leading-[22px] text-neutral-700">메모: {memo}</p>}
      </div>
      {phone && (
        <a href={`tel:${phone}`} aria-label={`${phoneLabel} 전화 ${phone}`} className={BTN_SECONDARY}>
          <Icon name="phone" />전화
        </a>
      )}
    </li>
  )
}

export default function VisitRows({ d, visits, tg }) {
  if (!Array.isArray(visits) || visits.length === 0) {
    // 출발 전 · 지점을 아직 못 받음: 상차지 · 하차지 두 곳 (왕복 하차 예정 시각은 이 응답에 없어서 쓰지 않음)
    return (
      <ol className="space-y-2" aria-label="운행 지점">
        <Row role="PICKUP" word="상차" status={d.pickupAt ? `예정 ${t(d.pickupAt)}` : null} statusTone="text-neutral-600"
          address={d.pickupAddress} detail={d.pickupDetailAddress}
          contact={[d.pickupContactName, d.pickupContactPhone].filter(Boolean).join(' · ')}
          phone={d.pickupContactPhone} phoneLabel="상차" />
        <Row role="DELIVERY" word="하차" status={!isRound(d) && d.deliveryDueAt ? `기한 ${t(d.deliveryDueAt)}` : null} statusTone="text-neutral-600"
          address={d.deliveryAddress} detail={d.deliveryDetailAddress}
          contact={[d.deliveryContactName, d.deliveryContactPhone].filter(Boolean).join(' · ')}
          phone={d.deliveryContactPhone} phoneLabel="하차" />
      </ol>
    )
  }
  return (
    <ol className="space-y-2" aria-label="운행 지점">
      {visits.map((v) => {
        const done = v.completedAt != null
        const cur = !done && tg.visit?.executionId === v.executionId
        const status = done ? `완료 ${t(v.completedAt)}${v.receiverName ? ` · 인수자 ${v.receiverName}` : ''}`
          : cur ? (v.arrivedAt ? `도착 ${t(v.arrivedAt)} · 지금` : '지금 가는 곳')
          : null
        const tone = done ? 'text-green-700' : 'text-blue-700'
        return (
          <Row key={v.executionId} role={v.visitRole} word={visitWord(v)} cur={cur} status={status} statusTone={tone}
            address={v.address} detail={v.detailAddress}
            contact={[v.scheduledAt ? `예정 ${t(v.scheduledAt)}` : null, v.contactName, v.contactPhone].filter(Boolean).join(' · ')}
            phone={done ? null : v.contactPhone} phoneLabel={visitWord(v)} cargo={v.cargo} memo={v.planMemo} />
        )
      })}
    </ol>
  )
}
