import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { acceptOffer, getMyOffers, rejectOffer } from '../../api/offerApi'
import { errorMessage } from '../../api/axios'
import { Alert, Empty, Loading } from '../../components/common/ui'
import { useConfirm } from '../../components/common/useConfirm'
import { dateTime, num, perKm, shortAddr, won } from '../../utils/format'
import { dayTime } from './open-list/requestText'
import TripButton from './trip-row/TripButton'
import MyTripsNav from './trip-row/MyTripsNav'
import TripHead from './trip-row/TripHead'
import { TripList, TripPanel } from './trip-row/TripPanel'
import TripRow, { TripPair } from './trip-row/TripRow'
import { dueClass } from './trip-row/tripStyle'

/*
 * 기사: 정기 운송 우선 제안 (P5-4, /driver/offers)
 * 화주가 정기 배송으로 만든 운송을 "먼저 해 주시겠어요" 하고 보낸 제안. 기한 안에 [수락]하면 바로 배차가 확정(진행 중으로 이동),
 * [거절]하거나 기한이 지나면 일반 요청으로 공개돼요. 제안이 걸린 동안 다른 기사에게는 안 보여요.
 * 모양: 기사 "운송 줄" (trip-row). 한 줄 = 경로(주소 앞 두 낱말) / 상차 · km · 톤 / [정기 제안] · 응답 기한 · 남은 시간 / 운송비 · km당 / [거절] [수락하기]
 *   응답에 화주 이름이 없어서 화주는 안 씀
 * 데이터: getMyOffers() / acceptOffer(offerId) → { shipmentAssignmentId } / rejectOffer(offerId)
 */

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
  const [confirm, confirmDialog] = useConfirm({ tone: 'console' })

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

  const rows = (o) => [['경로', `${shortAddr(o.pickupAddress)} → ${shortAddr(o.deliveryAddress)}`], ['상차', dateTime(o.pickupAt)], ['받는 금액', won(o.estimatedFare)]]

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
    <div className="break-keep">
      <MyTripsNav />
      {confirmDialog}
      <TripHead title="받은 제안" count={offers ? num(offers.length) : null} desc="정기 배송의 우선 기사로 먼저 받은 운송이에요. 기한 안에 수락하면 바로 배차돼요." />
      <div aria-live="polite" className="space-y-2 not-empty:mt-4"><Alert tone="console">{error}</Alert><Alert tone="console" type="success">{notice}</Alert></div>

      {!offers ? (error ? null : <Loading tone="console" />) : (
        <TripPanel left="경로 · 상차 · 응답 기한" right="금액" className="mt-3 sm:mt-4">
          {offers.length === 0 ? (
            <Empty tone="console" bare title="받은 제안이 없어요" desc="정기 배송의 우선 기사로 정해지면 새 운송이 만들어질 때 여기에 와요." />
          ) : (
            <TripList>
              {offers.map((o, i) => {
                const unit = perKm(o.estimatedFare, o.distanceKm)
                const busy = busyId === o.offerId
                return (
                  <li key={o.offerId}>
                    <TripRow
                      striped={i % 2 === 1}
                      route={{ from: shortAddr(o.pickupAddress), to: shortAddr(o.deliveryAddress) }}
                      when={[o.pickupAt ? `${dayTime(o.pickupAt)} 상차` : '상차 시각 없음', o.distanceKm != null && num(o.distanceKm, 'km'), o.requiredTonnage != null && num(o.requiredTonnage, '톤')].filter(Boolean).join(' · ')}
                      status={{ tone: 'wait', label: '정기 제안' }}
                      meta={[<span key="due" className={dueClass(o.expiresAt, now)}>응답 기한 {dayTime(o.expiresAt)} · {remaining(o.expiresAt, now)}</span>]}
                      amount={o.estimatedFare}
                      amountSub={unit ? `km당 ${num(unit)}원` : null}
                      actions={(
                        <TripPair>
                          <TripButton onClick={() => onReject(o)} disabled={busy}>거절</TripButton>
                          <TripButton variant="primary" onClick={() => onAccept(o)} busy={busy}>{busy ? '처리 중…' : '수락하기'}</TripButton>
                        </TripPair>
                      )}
                    />
                  </li>
                )
              })}
            </TripList>
          )}
        </TripPanel>
      )}
    </div>
  )
}
