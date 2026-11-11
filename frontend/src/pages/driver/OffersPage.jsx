import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { acceptOffer, getMyOffers, rejectOffer } from '../../api/offerApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, Empty, LineIcon, Loading, PageHead } from '../../components/common/ui'
import { useConfirm } from '../../components/common/useConfirm'
import { dateTime, num, shortAddr, won } from '../../utils/format'

/*
 * 기사: 정기 운송 우선 제안 (P5-4, /driver/offers)
 * 화주가 정기 배송으로 만든 운송을 "먼저 해 주시겠어요" 하고 보낸 제안. 기한 안에 [수락]하면 바로 배차가 확정(진행 중으로 이동),
 * [거절]하거나 기한이 지나면 일반 요청으로 공개돼요. 제안이 걸린 동안 다른 기사에게는 안 보여요.
 * 데이터: getMyOffers() / acceptOffer(offerId) → { shipmentAssignmentId } / rejectOffer(offerId)
 */
const ICON = 'M17 2l4 4-4 4M3 11V9a3 3 0 013-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 01-3 3H3'

/** 기한까지 남은 시간 "3시간 20분 남음" (지났으면 "기한이 지났어요") */
function remaining(expiresAt, now) {
  const ms = new Date(expiresAt).getTime() - now
  if (ms <= 0) return '기한이 지났어요'
  const min = Math.floor(ms / 60000)
  const h = Math.floor(min / 60)
  return h > 0 ? `${h}시간 ${min % 60}분 남음` : `${min}분 남음`
}

export default function OffersPage() {
  const navigate = useNavigate()
  const [offers, setOffers] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [now, setNow] = useState(() => Date.now())
  const [confirm, confirmDialog] = useConfirm()

  const load = async () => {
    try { setOffers((await getMyOffers()).data ?? []) } catch (err) { setError(errorMessage(err)) }
  }
  useEffect(() => {
    let alive = true
    getMyOffers()
      .then((res) => alive && setOffers(res.data ?? []))
      .catch((err) => alive && setError(errorMessage(err)))
    const tick = setInterval(() => alive && setNow(Date.now()), 30000) // 남은 시간 30초마다
    return () => { alive = false; clearInterval(tick) }
  }, [])

  const rows = (o) => [['경로', `${shortAddr(o.pickupAddress)} → ${shortAddr(o.deliveryAddress)}`], ['상차', dateTime(o.pickupAt)], ['운송비', won(o.estimatedFare)]]

  const onAccept = async (o) => {
    const ok = await confirm({ title: '이 운송을 수락할까요?', desc: '수락하면 바로 배차가 확정돼요.', rows: rows(o), okLabel: '수락하기', cancelLabel: '돌아가기' })
    if (!ok) return
    setBusyId(o.offerId)
    setError('')
    try {
      await acceptOffer(o.offerId)
      navigate('/driver/ongoing')
    } catch (err) { setError(errorMessage(err)); setBusyId(null); await load() }
  }

  const onReject = async (o) => {
    const ok = await confirm({ title: '이 제안을 거절할까요?', desc: '거절하면 이 운송이 다른 기사에게도 공개돼요.', rows: rows(o), okLabel: '거절하기', cancelLabel: '돌아가기', danger: true })
    if (!ok) return
    setBusyId(o.offerId)
    setError('')
    try { await rejectOffer(o.offerId); setNotice('제안을 거절했어요.'); await load() } catch (err) { setError(errorMessage(err)); await load() } finally { setBusyId(null) }
  }

  return (
    <>
      {confirmDialog}
      <PageHead icon={<LineIcon d={ICON} />} group="일감" title="정기 운송 제안" count={offers?.length} desc="화주가 정기 배송으로 만든 운송을 먼저 제안했어요. 기한 안에 수락하면 바로 배차가 확정돼요." />
      <div aria-live="polite" className="mb-4 space-y-2"><Alert>{error}</Alert><Alert type="success">{notice}</Alert></div>

      {!offers ? (error ? null : <Loading />) : offers.length === 0 ? (
        <Empty title="받은 제안이 없어요" desc="정기 배송의 우선 기사로 정해지면 새 운송이 만들어질 때 여기에 와요." />
      ) : (
        <ul className="space-y-3">
          {offers.map((o) => (
            <li key={o.offerId} className="rounded-xl border border-slate-200 bg-white px-5 py-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[17px] font-bold text-slate-900">{shortAddr(o.pickupAddress)} → {shortAddr(o.deliveryAddress)}</p>
                  <p className="mt-1.5 text-[15px] text-slate-700">상차 <b className="font-semibold tabular-nums text-slate-900">{dateTime(o.pickupAt)}</b> · {num(o.distanceKm, 'km')} · {num(o.requiredTonnage, '톤')}</p>
                  <p className="mt-0.5 text-[15px] font-semibold tabular-nums text-slate-900">{won(o.estimatedFare)}</p>
                  <p className={`mt-1.5 text-[13.5px] font-semibold ${new Date(o.expiresAt).getTime() - now < 3600000 ? 'text-rose-700' : 'text-amber-700'}`}>
                    응답 기한 <span className="tabular-nums">{dateTime(o.expiresAt)}</span> · {remaining(o.expiresAt, now)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" className="h-11 px-5" onClick={() => onReject(o)} disabled={busyId === o.offerId}>거절</Button>
                  <Button className="h-11 px-6" onClick={() => onAccept(o)} busy={busyId === o.offerId}>{busyId === o.offerId ? '처리 중…' : '수락하기'}</Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
