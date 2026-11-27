import { useState } from 'react'
import { dateTime, won } from '../../../utils/format'
import { CARD, ENTER, enterDelay, officeBtn } from '../office'
import { CardHead, Notice } from '../OfficeParts'

/*
 * 결제 · 수금 판 (fee 브랜치). 화주 요청 상세 오른쪽, 운송비 판 아래
 * - 내는 금액 = 운임(수수료 포함). 구성: 기사님 운임 + 플랫폼 수수료 10%
 * - 상태: 청구 전 / 입금 대기 / 입금 완료
 * - 선불: 입금 확인 전에는 기사님 목록에 안 보임 → 계좌 안내를 맨 위에
 * - 착불: 내는 곳이 받는 회사 → 청구 링크(/pay/{token})를 복사해 하차지 담당자에게 보냄
 * - 인수증 후불: 완료 확인 뒤 청구 → 그때 계좌 안내
 * data.payment = 서버 PaymentInfo
 */
const TONE = {
  WAITING: 'bg-amber-50 text-amber-800',
  PAID: 'bg-green-50 text-green-800',
  NONE: 'bg-gray-100 text-gray-700',
}

export default function PaymentCard({ data, delay = 3 }) {
  const p = data.payment
  const [copied, setCopied] = useState(false)
  if (!p) return null
  const cod = p.method === 'COD'
  const link = p.token ? `${window.location.origin}/pay/${p.token}` : null
  const rate = Math.round(Number(p.commissionRate ?? 0.1) * 100)
  const showAccount = p.status === 'WAITING' && !cod
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { setCopied(false) }
  }
  return (
    <section aria-labelledby="pay-h" className={`${CARD} ${ENTER}`} style={enterDelay(delay)}>
      <CardHead id="pay-h" title="결제" right={
        <span className={`inline-flex h-6 items-center rounded-md px-2 text-[13px] font-bold ${TONE[p.status] ?? TONE.NONE}`}>{p.statusLabel}</span>
      } />
      <div className="px-5 pb-4 pt-2">
        <p className="text-[14px] leading-5 text-gray-600">{p.methodLabel} · {cod ? '받는 회사가 내요' : '화주가 내요'}</p>
        <p className="mt-1 text-[22px] font-bold leading-8 tabular-nums text-gray-900">{won(p.amount)}</p>
        <dl className="mt-1.5 border-t border-gray-100 pt-2 text-[14px] leading-5 tabular-nums">
          <div className="flex justify-between gap-2 py-0.5"><dt className="text-gray-700">기사님 운임</dt><dd className="font-semibold text-gray-900">{won(p.driverPay)}</dd></div>
          <div className="flex justify-between gap-2 py-0.5"><dt className="text-gray-700">플랫폼 수수료 · {rate}%</dt><dd className="font-semibold text-gray-900">{won(p.commission)}</dd></div>
        </dl>

        {p.method === 'PREPAID' && p.status === 'WAITING' && (
          <Notice tone="warn" className="mt-3" detail="입금을 확인하면 그때부터 기사님 목록에 보이고 모집이 시작돼요.">아직 기사님께 보이지 않아요 · 선불 입금을 기다리는 중</Notice>
        )}
        {p.method === 'RECEIPT' && !p.status && <p className="mt-3 text-[14px] leading-5 text-gray-700">완료 확인을 누르면 청구돼요. 그때 아래 계좌로 입금해 주세요.</p>}
        {cod && (
          <div className="mt-3">
            <p className="text-[14px] leading-5 text-gray-700">
              {p.status === 'PAID' ? '받는 회사가 입금을 마쳤어요.' : p.status === 'WAITING' ? '물건을 받은 회사가 입금할 차례예요. 아래 청구 링크를 하차지 담당자에게 보내 주세요.' : '하차가 끝나면 받는 회사에 청구돼요. 청구 링크를 미리 보내 둘 수 있어요.'}
            </p>
            {link && p.status !== 'PAID' && (
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" onClick={copy} className={officeBtn('outline')}>{copied ? '복사했어요' : '청구 링크 복사'}</button>
                <a href={link} target="_blank" rel="noreferrer" className={officeBtn('outline')}>청구서 보기</a>
              </div>
            )}
            <span className="sr-only" aria-live="polite">{copied ? '청구 링크를 복사했어요' : ''}</span>
          </div>
        )}
        {(showAccount || (p.method === 'PREPAID' && p.status === 'WAITING')) && (
          <dl className="mt-3 rounded-lg bg-gray-50 px-3 py-2.5 text-[14px] leading-6">
            <div className="flex justify-between gap-2"><dt className="text-gray-600">입금 계좌</dt><dd className="font-semibold tabular-nums text-gray-900">{p.bank} {p.account}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-gray-600">예금주</dt><dd className="font-semibold text-gray-900">{p.holder}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-gray-600">입금자명</dt><dd className="font-semibold text-gray-900">{p.depositorHint}</dd></div>
          </dl>
        )}
        {p.status === 'PAID' && p.paidAt && <p className="mt-2 text-[14px] leading-5 text-gray-600">{dateTime(p.paidAt)} 입금 확인</p>}
      </div>
    </section>
  )
}
