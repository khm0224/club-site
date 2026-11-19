import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { getMyReports } from '../../api/reportApi'
import { errorMessage } from '../../api/axios'
import { Alert, Empty, FOCUS, LineIcon, Loading, PageHead } from '../../components/common/ui'
import { dateTime } from '../../utils/format'

/*
 * 내 신고 · 제재 (화주 · 기사 공용, /company/reports · /driver/reports)
 * 지금은 "내가 낸 신고"만 (D-17). 받은 제재 · 이의 제기는 이 화면에 이어서 붙음 (D-19)
 * 내가 신고당한 건은 여기 없음 — 서버가 내려 주지 않고, 처리되기 전에는 본인이 알 수도 없음
 */
const FLAG = 'M5 21V4M5 4h11l-2 4 2 4H5'

// 신고 상태 → 점 색 · 한 줄 설명 (서버 statusLabel 은 접수 · 검토 중 · 처리함 · 기각)
const STATUS = {
  RECEIVED: { dot: 'bg-amber-500', note: '접수됐어요. 관리자가 곧 확인해요.' },
  IN_REVIEW: { dot: 'bg-indigo-500', note: '관리자가 확인하는 중이에요.' },
  ACTION_TAKEN: { dot: 'bg-emerald-500', note: '확인을 마치고 필요한 조치를 했어요.' },
  DISMISSED: { dot: 'bg-slate-400', note: '확인했지만 조치하지 않았어요.' },
}

export default function ReportsPage() {
  const role = useSelector((s) => s.user?.userType)
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const res = await getMyReports()
      setRows(res.data)
      setError('')
    } catch (err) {
      setError(errorMessage(err))
    }
  }, [])

  useEffect(() => { Promise.resolve().then(load) }, [load])

  const where = role === 'DRIVER' ? '운송 내역에서 운송을 펼치면' : '요청 상세 화면에서'

  return (
    <>
      <PageHead icon={<LineIcon d={FLAG} />} tile="bg-rose-100 text-rose-700" group={role === 'DRIVER' ? '내 정보' : '계정'} title="신고 · 제재"
        count={rows ? rows.length : null} desc="내가 낸 신고의 처리 상황을 볼 수 있어요." />
      <Alert live className="mb-4">{error}</Alert>
      {!rows && !error && <Loading />}
      {error && !rows && <button type="button" onClick={load} className={`rounded text-[14px] font-semibold text-slate-700 underline underline-offset-4 ${FOCUS}`}>다시 불러오기</button>}

      {rows && (
        <section aria-labelledby="my-reports-h">
          <h2 id="my-reports-h" className="mb-3 text-[17px] font-bold text-slate-900">내가 낸 신고</h2>
          {rows.length === 0 ? (
            <Empty title="낸 신고가 없어요" desc={`${where} 신고할 수 있어요. 기사님이 수락한 운송부터 신고할 수 있어요.`} />
          ) : (
            <ul className="space-y-3">
              {rows.map((r) => {
                const s = STATUS[r.status] ?? { dot: 'bg-slate-400', note: '' }
                return (
                  <li key={r.reportId} className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <span className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 text-[13.5px] font-semibold leading-none text-slate-800">
                          <span className={`h-2 w-2 rounded-full ${s.dot}`} aria-hidden="true" />
                          {r.statusLabel}
                        </span>
                        <p className="mt-2 text-[16px] font-semibold text-slate-900">{r.reasonLabel}</p>
                        <p className="text-[13px] text-slate-600">
                          {r.reportedName ? `${r.reportedName}님 · ` : ''}
                          {role === 'COMPANY'
                            ? <Link to={`/company/requests/${r.shipmentId}`} className={`rounded underline underline-offset-4 hover:text-slate-900 ${FOCUS}`}>운송번호 {r.shipmentId}</Link>
                            : <>운송번호 {r.shipmentId}</>}
                        </p>
                      </div>
                      <p className="text-[13px] tabular-nums text-slate-600">{dateTime(r.createdAt)} 접수</p>
                    </div>
                    <p className="mt-3 whitespace-pre-wrap break-words rounded-lg bg-slate-50 px-3 py-2.5 text-[14px] leading-relaxed text-slate-800">{r.description}</p>
                    <p className="mt-2 text-[14px] text-slate-700">
                      {s.note}
                      {r.handledAt && <span className="ml-1.5 tabular-nums text-slate-600">({dateTime(r.handledAt)})</span>}
                    </p>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
    </>
  )
}
