import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { getPublicPayment } from '../api/paymentApi'
import { errorMessage } from '../api/axios'
import { Logo } from '../components/common/ui'
import { dateTime, won } from '../utils/format'

/*
 * 착불 청구서 (fee 브랜치) — /pay/{token}, 로그인 없음
 * 물건을 받은 회사(하차지)가 보는 화면: 낼 금액(수수료 포함) · 입금 계좌 · 입금자명 · 지금 상태
 * 화주가 요청 상세에서 링크를 복사해 하차지 담당자에게 보냄. 기사 · 수수료 내역은 보여 주지 않음
 */
const STAGE_TONE = {
  WAITING: 'bg-amber-50 text-amber-800 ring-amber-200',
  PAID: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  BEFORE_DELIVERY: 'bg-gray-100 text-gray-700 ring-gray-200',
  CANCELLED: 'bg-gray-100 text-gray-600 ring-gray-200',
}

export default function PublicPaymentPage() {
  const { token } = useParams()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let alive = true
    getPublicPayment(token)
      .then((res) => { if (alive) setData(res.data) })
      .catch((err) => { if (alive) setError(err?.response?.status === 404 ? '청구서를 찾을 수 없어요. 링크를 다시 확인해 주세요.' : errorMessage(err)) })
    return () => { alive = false }
  }, [token])

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-8 sm:py-14">
      <div className="mx-auto max-w-[480px]">
        <Logo />
        <h1 className="mt-6 text-[24px] font-bold leading-8 text-gray-900">착불 운송비 청구서</h1>
        {!data && !error && <p className="mt-6 text-[15px] text-gray-600">불러오는 중…</p>}
        {error && <p role="alert" className="mt-6 rounded-lg bg-rose-50 px-4 py-3 text-[15px] text-rose-700">{error}</p>}
        {data && (
          <section className="mt-5 rounded-xl border border-gray-200 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <div className="border-b border-gray-100 px-5 py-4">
              <span className={`inline-flex h-7 items-center rounded-full px-3 text-[14px] font-bold ring-1 ring-inset ${STAGE_TONE[data.stage] ?? STAGE_TONE.BEFORE_DELIVERY}`}>{data.stageLabel}</span>
              <p className="mt-3 text-[14px] leading-5 text-gray-600">낼 금액</p>
              <p className="text-[32px] font-bold leading-10 tabular-nums text-gray-900">{won(data.amount)}</p>
              <p className="mt-1 text-[14px] leading-5 text-gray-600">운송비 · 플랫폼 수수료 포함</p>
            </div>
            <dl className="px-5 py-4 text-[15px] leading-6">
              <Row k="운송">{data.title}</Row>
              <Row k="보낸 곳">{data.senderName ?? '-'} · {data.pickupArea}</Row>
              <Row k="받는 곳">{data.deliveryAddress}</Row>
              <Row k="상차">{dateTime(data.pickupAt)} · {data.shipmentStatusLabel}</Row>
            </dl>
            {data.stage !== 'CANCELLED' && data.stage !== 'PAID' && (
              <div className="mx-5 mb-5 rounded-lg bg-gray-50 px-4 py-3 text-[15px] leading-6">
                <p className="font-semibold text-gray-900">입금 계좌</p>
                <p className="mt-1 tabular-nums text-gray-900">{data.bank} {data.account}</p>
                <p className="text-gray-700">예금주 {data.holder}</p>
                <p className="mt-1 text-gray-700">입금자명에 <b className="font-semibold text-gray-900">{data.depositorHint}</b>을 꼭 적어 주세요.</p>
              </div>
            )}
            {data.stage === 'PAID' && <p className="px-5 pb-5 text-[15px] text-gray-700">{dateTime(data.paidAt)}에 입금이 확인됐어요. 감사합니다.</p>}
          </section>
        )}
        <p className="mt-6 text-[13px] leading-5 text-gray-500">이 청구서는 화물잇다에서 운송을 요청한 회사가 보낸 링크예요. 입금 확인은 화물잇다가 해요.</p>
      </div>
    </main>
  )
}

function Row({ k, children }) {
  return (
    <div className="flex gap-3 py-1">
      <dt className="w-16 shrink-0 text-gray-600">{k}</dt>
      <dd className="min-w-0 break-words text-gray-900">{children}</dd>
    </div>
  )
}
