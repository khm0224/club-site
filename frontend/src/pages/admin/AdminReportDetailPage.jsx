import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { dismissReport, getAdminReport, reviewReport } from '../../api/reportApi'
import { errorMessage } from '../../api/axios'
import { Alert, AppTitle, Button, FOCUS, Loading, Sheet } from '../../components/common/ui'
import { useReason } from '../../components/common/useReason'
import ReportStatusChip from '../../components/report/ReportStatusChip'
import SanctionDialog from '../../components/report/SanctionDialog'
import { useModal } from '../../components/report/useModal'
import { dateTime } from '../../utils/format'

/*
 * 관리자 신고 상세 (3차 C1, D-18): 신고 글 · 양쪽의 지난 기록 · 운송 기록을 한 화면에서 보고 검토 시작 · 기각 · 제재
 * 처리 요청의 응답은 갱신된 상세라 그대로 화면에 반영 (이미 처리했으면 서버가 409 문구를 줌)
 * 거짓 신고가 반복되는지는 신고한 사람의 "기각" 수로 봄 — 자동 제재는 없고 판단은 관리자가 함
 */
const USER_TYPE = { COMPANY: '화주', DRIVER: '기사' }

export default function AdminReportDetailPage() {
  const { id } = useParams()
  return <ReportDetail key={id} id={id} />
}

function ReportDetail({ id }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('') // 불러오기 실패
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState(false)
  const [askReason, reasonDialog] = useReason()
  const [askSanction, sanctionDialog] = useModal(SanctionDialog)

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
    try {
      const res = await reviewReport(id)
      setData(res.data)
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
    if (res && res !== true) { setData(res); setActionError('') }
  }
  const onSanction = async () => {
    const res = await askSanction({ reportId: id, targetName: data.reported.name })
    if (res) { setData(res); setActionError('') }
  }

  if (!data) {
    return (
      <>
        <BackLink />
        {error ? (
          <>
            <Alert live>{error}</Alert>
            <Button variant="outline" className="mt-3" onClick={load}>다시 불러오기</Button>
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
      <AppTitle
        back={<BackLink />}
        title={<span className="flex flex-wrap items-center gap-3">신고 {data.reportId} <ReportStatusChip status={data.status} label={data.statusLabel} /></span>}
        desc={`${data.reasonLabel} · ${dateTime(data.createdAt)} 접수`}
      />
      <Alert live className="mb-4">{actionError}</Alert>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(300px,1fr)]">
        <div className="space-y-4">
          <Sheet title="신고 내용" bodyClassName="px-5 py-4">
            <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-slate-900">{data.description}</p>
            {!open && (
              <dl className="mt-4 space-y-1 border-t border-slate-100 pt-3 text-[14px]">
                <div className="flex gap-2"><dt className="w-24 shrink-0 text-slate-500">처리</dt><dd>{data.handledByName ?? '-'} · {dateTime(data.handledAt)}</dd></div>
                <div className="flex gap-2"><dt className="w-24 shrink-0 text-slate-500">관리자 메모</dt><dd className="whitespace-pre-wrap break-words">{data.adminMemo || '-'}</dd></div>
              </dl>
            )}
          </Sheet>
          <div className="grid gap-4 sm:grid-cols-2">
            <PartyCard title="신고한 사람" p={data.reporter} />
            <PartyCard title="신고당한 사람" p={data.reported} />
          </div>
          <TransportCard data={data} />
        </div>

        <Sheet title="처리" bodyClassName="px-5 py-4" className="lg:sticky lg:top-4">
          {open ? (
            <>
              <p className="text-[14px] leading-relaxed text-slate-700">
                {data.status === 'RECEIVED' ? '내용을 확인하고 검토를 시작하거나, 바로 기각 · 제재할 수 있어요.' : '검토 중이에요. 기각하거나 제재해 주세요.'}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {data.status === 'RECEIVED' && <Button variant="outline" busy={busy} onClick={onReview}>검토 시작</Button>}
                <Button variant="outline" disabled={busy} onClick={onDismiss}>기각</Button>
                <Button variant="danger" disabled={busy} onClick={onSanction}>제재하기</Button>
              </div>
            </>
          ) : (
            <p className="text-[14px] leading-relaxed text-slate-700">이미 처리한 신고예요. 제재를 취소하려면 <Link to="/admin/sanctions" className={`rounded font-semibold text-indigo-700 underline underline-offset-4 ${FOCUS}`}>제재 목록</Link>에서 할 수 있어요.</p>
          )}
        </Sheet>
      </div>
    </>
  )
}

function BackLink() {
  return (
    <Link to="/admin/reports" className={`mb-3 inline-flex items-center gap-1 rounded text-[14px] font-semibold text-slate-600 hover:text-slate-900 ${FOCUS}`}>
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
      신고 목록
    </Link>
  )
}

/* 한 사람의 지난 기록. 신고한 사람은 "기각" 수가 거짓 신고 여부를 보는 값이라 0보다 크면 눈에 띄게 */
function PartyCard({ title, p }) {
  const stat = (label, value, warn = false) => (
    <div className="flex justify-between gap-2"><dt className="text-slate-600">{label}</dt><dd className={`tabular-nums ${warn ? 'font-bold text-rose-700' : 'font-semibold text-slate-900'}`}>{value}</dd></div>
  )
  return (
    <Sheet title={title} bodyClassName="px-5 py-4">
      <p className="text-[16px] font-bold text-slate-900">{p.name} <span className="text-[13px] font-medium text-slate-600">{USER_TYPE[p.userType] ?? p.userType}</span></p>
      <dl className="mt-3 space-y-1.5 text-[14px]">
        {stat('낸 신고', `${p.reportsFiled}건`)}
        {stat('그중 기각', `${p.reportsDismissed}건`, p.reportsDismissed > 0)}
        {stat('받은 신고', `${p.reportsReceived}건`)}
        {stat('받은 제재', `${p.sanctionsReceived}건${p.sanctionsRevoked > 0 ? ` (취소 ${p.sanctionsRevoked})` : ''}`, p.sanctionsReceived - (p.sanctionsRevoked ?? 0) > 0)}
        {stat('받은 평점', p.ratingAverage == null ? '-' : `${p.ratingAverage.toFixed(1)}점 (${p.ratingCount}건)`)}
      </dl>
    </Sheet>
  )
}

const LOG = [['acceptedAt', '수락'], ['departedAt', '출발'], ['pickedUpAt', '상차'], ['deliveredAt', '하차'], ['endedAt', '종료']]

function TransportCard({ data }) {
  const s = data.shipment
  const a = data.assignment
  return (
    <Sheet title="운송 기록" bodyClassName="px-5 py-4">
      <p className="text-[15px] font-semibold text-slate-900">{s.title} <span className="text-[13px] font-medium text-slate-600">운송번호 {s.shipmentId} · {s.statusLabel}</span></p>
      <p className="mt-1 text-[14px] text-slate-700">{s.pickupAddress} <span aria-label="에서">→</span> {s.deliveryAddress}</p>
      <h3 className="mt-4 text-[14px] font-bold text-slate-900">배차 · {a.statusLabel}</h3>
      <ol className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-[14px]" aria-label="배차 진행 기록">
        {LOG.filter(([k]) => a[k]).map(([k, label]) => (
          <li key={k}><span className="font-semibold text-slate-900">{label}</span> <span className="tabular-nums text-slate-700">{dateTime(a[k])}</span></li>
        ))}
      </ol>
      {a.cancellationReason && <p className="mt-1.5 text-[14px] text-rose-700">취소 사유: {a.cancellationReason}</p>}
      {data.visits?.length > 0 && (
        <>
          <h3 className="mt-4 text-[14px] font-bold text-slate-900">지점별 운행</h3>
          <ol className="mt-1.5 space-y-2">
            {data.visits.map((v, i) => (
              <li key={i} className="rounded-lg bg-slate-50 px-3 py-2 text-[14px]">
                <p><span className="font-semibold text-slate-900">{v.visitRoleLabel}</span> <span className="text-slate-700">{v.address}</span></p>
                <p className="text-[13px] tabular-nums text-slate-600">
                  도착 {v.arrivedAt ? dateTime(v.arrivedAt) : '-'} · 완료 {v.completedAt ? dateTime(v.completedAt) : '-'}
                  {v.receiverName && ` · 인수자 ${v.receiverName}`}
                </p>
                {v.memo && <p className="text-[13px] text-slate-700">메모: {v.memo}</p>}
              </li>
            ))}
          </ol>
        </>
      )}
    </Sheet>
  )
}
