import { Plate } from '../../../components/common/ui'
import VehicleLoanPanel from '../../../components/common/VehicleLoanPanel'
import ActionPanel from './ActionPanel'
import InfoPanel from './InfoPanel'
import { isRound } from './trip'

/*
 * 진행 중 카드 한 장 (배차 콘솔 모양: 먹색 테두리 · 모서리 없음, 휴대폰은 화면 끝까지 · 위아래 선만)
 * 먹색 띠 "화주 · 운송번호 (· 왕복)" + 번호판 → 1280px 이상 [할 일 | 운송 정보 460px 이상 · 카드의 40%], 그 밖은 위아래
 * ids: { heading(포커스 자리), btn(큰 버튼), error(오류 문구) }
 */
export default function RunCard({ d, tg, entry, now, busy, error, ids, onDepart, onArrive, onComplete, onReload, onCancel }) {
  return (
    <article aria-labelledby={ids.heading} className="-mx-4 scroll-mt-20 rounded-none border-y border-neutral-900 bg-white sm:mx-0 sm:border">
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-1 bg-neutral-800 px-4 py-2 text-[16px] font-bold leading-6 text-white sm:px-5">
        <span className="min-w-0 break-words">
          {d.companyName ?? '화주'} · 운송번호 <span className="tabular-nums">{d.shipmentId}</span>{isRound(d) ? ' · 왕복' : ''}
        </span>
        {d.plateNumber && <Plate tone="console" number={d.plateNumber} />}
      </div>
      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(460px,40%)]">
        <ActionPanel d={d} tg={tg} entry={entry} now={now} busy={busy} error={error} ids={ids}
          onDepart={onDepart} onArrive={onArrive} onComplete={onComplete} onReload={onReload} />
        <InfoPanel d={d} visits={entry?.visits} tg={tg} busy={busy} onCancel={onCancel} />
      </div>
      <div className="px-4"><VehicleLoanPanel shipmentId={d.shipmentId} mode="driver" refreshKey={d.status} /></div>
    </article>
  )
}
