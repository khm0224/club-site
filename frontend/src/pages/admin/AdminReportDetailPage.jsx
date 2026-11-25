import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { dismissReport, getAdminReport, reviewReport } from '../../api/reportApi'
import { errorMessage } from '../../api/axios'
import { Alert, FOCUS, Loading } from '../../components/common/ui'
import { useReason } from '../../components/common/useReason'
import { CARD, officeBtn } from '../../components/company/office'
import { OfficeHead, OfficeIcon } from '../../components/company/OfficeParts'
import { useAdminCounts, useFocusAfterReload } from '../../components/admin/admin'
import ReportStatusChip from '../../components/report/ReportStatusChip'
import SanctionDialog from '../../components/report/SanctionDialog'
import { useModal } from '../../components/report/useModal'
import { dateTime } from '../../utils/format'

/*
 * 관리자 신고 상세 (3차 C1, D-18): 신고 글 · 양쪽의 지난 기록 · 운송 기록을 한 화면에서 보고 검토 시작 · 기각 · 제재
 * 처리 요청의 응답은 갱신된 상세라 그대로 화면에 반영 (이미 처리했으면 서버가 409 문구를 줌)
 * 거짓 신고가 반복되는지는 신고한 사람의 "기각" 수로 봄 — 자동 제재는 없고 판단은 관리자가 함
 * 사무용 겉모양: 넓으면(lg) 오른쪽 "처리" 판이 따라 내려옴(sticky) → 1280×720 에서 읽는 동안 버튼이 늘 보임
 *   좁으면 신고 내용 바로 아래에 "처리" 판 (덮지 않게 sticky 없음). 처리 오류 · 처리한 사람 · 시각 · 관리자 메모도 이 판 안에
 * 당사자 기록의 눈에 띄는 값(기각 > 0 · 효력 있는 제재 > 0)은 아직 처리 전일 때만 주황 (판단할 일이 있을 때만)
 */
const USER_TYPE = { COMPANY: '화주', DRIVER: '기사' }
const BACK = `-ml-1 mb-2 inline-flex min-h-10 items-center gap-1 rounded-md pl-0.5 pr-2 text-[15px] font-semibold text-gray-700 hover:text-gray-900 ${FOCUS}`
const LINK = `rounded font-semibold text-indigo-700 underline underline-offset-4 hover:text-indigo-900 ${FOCUS}`

export default function AdminReportDetailPage() {
  const { id } = useParams()
  return <ReportDetail key={id} id={id} />
}

function ReportDetail({ id }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('') // 불러오기 실패
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState(false)
  const [askReason, reasonDialog] = useReason({ skin: 'office' })
  const [askSanction, sanctionDialog] = useModal(SanctionDialog)
  const panelRef = useRef(null)
  const { refreshCounts } = useAdminCounts() // 처리하면 사이드바 · 운영 현황 건수도 바로
  // 처리 뒤 버튼이 사라져 포커스가 떨어지면 "처리" 제목으로
  const markFocus = useFocusAfterReload(data, 'report', panelRef)

  const load = useCallback(async () => {
    try {
      const res = await getAdminReport(id)
      setData(res.data)
      setError('')
    } catch (err) {
      setError(errorMessage(err))
    }
  }, [id])

  useEffect(() => { Promise.resolve().then(load) }, [load])

  const onReview = async () => {
    setBusy(true)
    setActionError('')
    markFocus(id)
    try {
      const res = await reviewReport(id)
      setData(res.data)
      refreshCounts()
    } catch (err) {
      setActionError(errorMessage(err))
      await load() // 이미 다른 관리자가 처리했을 수 있으니 최신 상태로
    } finally {
      setBusy(false)
    }
  }
  const onDismiss = async () => {
    const res = await askReason({
      title: '이 신고를 기각할까요?', desc: '신고한 사람에게는 "조치하지 않았어요"라고만 알려요. 기각 사유는 관리자만 봐요.',
      label: '기각 사유', okLabel: '기각하기', cancelLabel: '돌아가기', danger: true,
      onSubmit: async (memo) => (await dismissReport(id, memo)).data,
    })
    if (res && res !== true) { markFocus(id); setData(res); setActionError(''); refreshCounts() }
  }
  const onSanction = async () => {
    const res = await askSanction({ reportId: id, targetName: data.reported.name })
    if (res) { markFocus(id); setData(res); setActionError(''); refreshCounts() }
  }

  if (!data) {
    return (
      <>
        <BackLink />
        {error ? (
          <>
            <Alert live>{error}</Alert>
            <button type="button" onClick={load} className={`${officeBtn('outline')} mt-3`}>다시 불러오기</button>
          </>
        ) : <Loading />}
      </>
    )
  }

  const open = data.status === 'RECEIVED' || data.status === 'IN_REVIEW'
  return (
    <>
      {reasonDialog}
      {sanctionDialog}
      <OfficeHead
        back={{ to: '/admin/reports', label: '신고 목록' }}
        title={<span className="flex flex-wrap items-center gap-3">신고 {data.reportId} <ReportStatusChip status={data.status} label={data.statusLabel} /></span>}
        desc={`${data.reasonLabel} · ${dateTime(data.createdAt)} 접수`}
        className="mb-5"
      />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card title="신고 내용" className="lg:col-start-1 lg:row-start-1">
          <p className="whitespace-pre-wrap break-words text-[16px] leading-7 text-gray-900">{data.description}</p>
        </Card>

        <section aria-labelledby="report-action-title" className={`${CARD} lg:sticky lg:top-4 lg:col-start-2 lg:row-span-3 lg:row-start-1`}>
          <div className="px-5 pt-4">
            <h2 id="report-action-title" ref={panelRef} tabIndex={-1} className="w-fit rounded text-[16px] font-bold leading-6 text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2">처리</h2>
          </div>
          <div className="px-5 pb-5 pt-2">
            {open ? (
              <>
                <p className="text-[15px] leading-6 text-gray-700">
                  {data.status === 'RECEIVED' ? '내용을 확인하고 검토를 시작하거나, 바로 기각 · 제재할 수 있어요.' : '검토 중이에요. 기각하거나 제재해 주세요.'}
                </p>
                <div className="mt-4 flex flex-wrap gap-2 lg:grid">
                  {data.status === 'RECEIVED' && (
                    <button type="button" aria-busy={busy || undefined} onClick={busy ? undefined : onReview} className={officeBtn('primary', 'lg')}>{busy ? '처리 중…' : '검토 시작'}</button>
                  )}
                  <button type="button" disabled={busy} onClick={onDismiss} className={`${officeBtn('outline', 'lg')} disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-600`}>기각</button>
                  <button type="button" disabled={busy} onClick={onSanction} className={`${officeBtn('danger', 'lg')} disabled:cursor-not-allowed disabled:border-gray-200 disabled:bg-gray-100 disabled:text-gray-600`}>제재하기</button>
                </div>
              </>
            ) : (
              <>
                <dl className="divide-y divide-gray-100 border-y border-gray-100">
                  <div className="grid gap-0.5 py-2.5">
                    <dt className="text-[14px] font-medium leading-6 text-gray-600">처리</dt>
                    <dd className="text-[15px] leading-6 tabular-nums text-gray-900">{data.handledByName ?? '-'} · {dateTime(data.handledAt)}</dd>
                  </div>
                  <div className="grid gap-0.5 py-2.5">
                    <dt className="text-[14px] font-medium leading-6 text-gray-600">관리자 메모</dt>
                    <dd className="whitespace-pre-wrap break-words text-[15px] leading-6 text-gray-900">{data.adminMemo || '-'}</dd>
                  </div>
                </dl>
                <p className="mt-3 text-[15px] leading-6 text-gray-700">이미 처리한 신고예요. 제재를 취소하려면 <Link to="/admin/sanctions" className={LINK}>제재 목록</Link>에서 할 수 있어요.</p>
              </>
            )}
            <Alert live className="mt-3">{actionError}</Alert>
          </div>
        </section>

        <Card title="당사자" className="lg:col-start-1 lg:row-start-2" bodyClassName="@container px-0 pb-1 pt-0">
          <div className="grid divide-y divide-gray-100 @min-[560px]:grid-cols-2 @min-[560px]:divide-x @min-[560px]:divide-y-0">
            <Party title="신고한 사람" p={data.reporter} flag={open} />
            <Party title="신고당한 사람" p={data.reported} flag={open} />
          </div>
        </Card>
        <TransportCard data={data} className="lg:col-start-1 lg:row-start-3" />
      </div>
    </>
  )
}

function BackLink() {
  return <Link to="/admin/reports" className={BACK}><OfficeIcon name="left" size={18} />신고 목록</Link>
}

/** 판 하나: 제목 16px + 본문 (판 안에 판 없음) */
function Card({ title, className = '', bodyClassName = 'px-5 pb-5 pt-2', children }) {
  return (
    <section className={`${CARD} ${className}`}>
      <h2 className="px-5 pt-4 text-[16px] font-bold leading-6 text-gray-900">{title}</h2>
      <div className={bodyClassName}>{children}</div>
    </section>
  )
}

/* 한 사람의 지난 기록. 신고한 사람은 "기각" 수가 거짓 신고 여부를 보는 값이라 0보다 크면 눈에 띄게 (처리 전일 때만 주황) */
function Party({ title, p, flag }) {
  const stat = (label, value, warn = false) => (
    <div className="flex justify-between gap-3 py-1">
      <dt className="text-gray-600">{label}</dt>
      <dd className={`tabular-nums ${warn ? `font-bold ${flag ? 'text-amber-800' : 'text-gray-900'}` : 'font-semibold text-gray-900'}`}>{value}</dd>
    </div>
  )
  return (
    <div className="px-5 py-3">
      <h3 className="text-[14px] font-semibold leading-5 text-gray-600">{title}</h3>
      <p className="mt-1 text-[17px] font-bold leading-6 text-gray-900">{p.name} <span className="text-[14px] font-medium text-gray-600">{USER_TYPE[p.userType] ?? p.userType}</span></p>
      <dl className="mt-2 text-[15px] leading-6">
        {stat('낸 신고', `${p.reportsFiled}건`)}
        {stat('그중 기각', `${p.reportsDismissed}건`, p.reportsDismissed > 0)}
        {stat('받은 신고', `${p.reportsReceived}건`)}
        {stat('받은 제재', `${p.sanctionsReceived}건${p.sanctionsRevoked > 0 ? ` (취소 ${p.sanctionsRevoked})` : ''}`, p.sanctionsReceived - (p.sanctionsRevoked ?? 0) > 0)}
        {stat('받은 평점', p.ratingAverage == null ? '-' : `${p.ratingAverage.toFixed(1)}점 (${p.ratingCount}건)`)}
      </dl>
    </div>
  )
}

const LOG = [['acceptedAt', '수락'], ['departedAt', '출발'], ['pickedUpAt', '상차'], ['deliveredAt', '하차'], ['endedAt', '종료']]

function TransportCard({ data, className }) {
  const s = data.shipment
  const a = data.assignment
  return (
    <Card title="운송 기록" className={className}>
      <p className="text-[16px] font-semibold leading-6 text-gray-900">{s.title} <span className="text-[14px] font-medium text-gray-600">운송번호 {s.shipmentId} · {s.statusLabel}</span></p>
      <p className="mt-1 text-[15px] leading-6 text-gray-800">{s.pickupAddress} <span className="text-gray-600" aria-label="에서">→</span> {s.deliveryAddress}</p>
      <h3 className="mt-4 text-[15px] font-bold leading-6 text-gray-900">배차 · {a.statusLabel}</h3>
      <ol className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-[15px] leading-6" aria-label="배차 진행 기록">
        {LOG.filter(([k]) => a[k]).map(([k, label]) => (
          <li key={k}><span className="font-semibold text-gray-900">{label}</span> <span className="tabular-nums text-gray-700">{dateTime(a[k])}</span></li>
        ))}
      </ol>
      {a.cancellationReason && <p className="mt-1.5 text-[15px] leading-6 text-gray-800"><span className="text-gray-600">취소 사유: </span>{a.cancellationReason}</p>}
      {data.visits?.length > 0 && (
        <>
          <h3 className="mt-4 text-[15px] font-bold leading-6 text-gray-900">지점별 운행</h3>
          <ol className="mt-1 divide-y divide-gray-100 border-y border-gray-100">
            {data.visits.map((v, i) => (
              <li key={i} className="py-2.5 text-[15px] leading-6">
                <p><span className="font-semibold text-gray-900">{v.visitRoleLabel}</span> <span className="text-gray-800">{v.address}</span></p>
                <p className="text-[14px] leading-5 tabular-nums text-gray-700">
                  도착 {v.arrivedAt ? dateTime(v.arrivedAt) : '-'} · 완료 {v.completedAt ? dateTime(v.completedAt) : '-'}
                  {v.receiverName && ` · 인수자 ${v.receiverName}`}
                </p>
                {v.memo && <p className="mt-0.5 text-[14px] leading-5 text-gray-800">메모: {v.memo}</p>}
              </li>
            ))}
          </ol>
        </>
      )}
    </Card>
  )
}
