import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { changeAssignment, getCurrentAssignments } from '../../api/assignmentApi'
import { errorMessage } from '../../api/axios'
import { Alert, CargoTag, DispatchBadge, Empty, FOCUS, LineIcon, Loading, MapLink, PageHead, RouteLines } from '../../components/common/ui'
import { DRIVER_ICON } from '../../utils/driverIcons'
import { dateTime, driveTime, elapsedText, num, won } from '../../utils/format'

/*
 * 기사: 진행 중인 운송. 버튼 하나로 다음 단계(출발 → 상차 → 하차)로 넘깁니다.
 * 운행 중에 보는 화면이라 "지금 할 일" 판을 단계 바로 아래, 크게 둔다.
 * 지금 가야 할 곳(상차 전이면 상차지, 상차 뒤면 하차지)에 길찾기 버튼.
 * 30초마다 조용히 다시 불러옴(화주 취소 등 반영). 탭이 안 보이거나 버튼 처리 중이면 쉼, 화면에 돌아오면 바로 한 번
 * 넓은 PC에선 카드 안을 두 칸으로 (왼쪽 할 일 / 오른쪽 경로 · 정보)
 * 데이터: getCurrentAssignments() / changeAssignment(id, step) 그대로
 */
const NEXT = {
  ASSIGNED: { step: 'depart', label: '출발하기', desc: '상차지로 출발할 때 눌러 주세요.' },
  DEPARTED: { step: 'pickup', label: '상차 완료', desc: '짐을 다 실었으면 눌러 주세요.' },
  PICKED_UP: { step: 'complete', label: '하차 완료', desc: '하차지에 짐을 내렸으면 눌러 주세요.' },
}
const STEPS = [['ASSIGNED', '수락', 'acceptedAt'], ['DEPARTED', '출발', 'departedAt'], ['PICKED_UP', '상차', 'pickedUpAt'], ['COMPLETED', '하차', 'completedAt']]
// 다음 단계 아래에 쓰는 지금 하는 일
const NEXT_WORD = ['', '출발 준비 중', '상차지로 가는 중', '하차지로 가는 중']
// 최근에 수락한 운송이 맨 위 (빈 응답이어도 깨지지 않게)
// 받은 시각 (렌더 밖에서만 부름)
const stamp = () => Date.now()
const newestFirst = (arr) => [...(arr ?? [])].sort((a, b) => b.dispatchId - a.dispatchId)

export default function OngoingPage() {
  const [list, setList] = useState(null)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [updatedAt, setUpdatedAt] = useState(null)
  const [now, setNow] = useState(() => Date.now())
  const busyRef = useRef(null) // 자동 새로고침이 버튼 처리 중간에 끼어들지 않게

  const load = async () => {
    try {
      const res = await getCurrentAssignments()
      setList(newestFirst(res.data))
      setUpdatedAt(stamp())
    } catch (err) {
      setError(errorMessage(err))
    }
  }
  useEffect(() => {
    let alive = true
    getCurrentAssignments()
      .then((res) => { if (alive) { setList(newestFirst(res.data)); setUpdatedAt(Date.now()) } })
      .catch((err) => alive && setError(errorMessage(err)))
    return () => { alive = false }
  }, [])

  // 30초마다 자동 새로고침 + 10초마다 "n분 전" 갱신
  useEffect(() => {
    let alive = true
    const refresh = () => {
      if (document.hidden || busyRef.current != null) return
      getCurrentAssignments()
        .then((res) => {
          if (!alive || busyRef.current != null) return
          setList(newestFirst(res.data))
          setUpdatedAt(Date.now())
        })
        .catch(() => {}) // 잠깐 끊겨도 화면은 그대로, 다음 번에 다시
    }
    const poll = setInterval(refresh, 30000)
    const tick = setInterval(() => setNow(Date.now()), 10000)
    const onShow = () => { if (!document.hidden) { setNow(Date.now()); refresh() } }
    document.addEventListener('visibilitychange', onShow)
    return () => {
      alive = false
      clearInterval(poll)
      clearInterval(tick)
      document.removeEventListener('visibilitychange', onShow)
    }
  }, [])

  const run = async (d, step, confirmMsg) => {
    if (confirmMsg && !window.confirm(confirmMsg)) return
    setBusyId(d.dispatchId)
    busyRef.current = d.dispatchId
    setError('')
    try { await changeAssignment(d.dispatchId, step); await load() } catch (err) { setError(errorMessage(err)) } finally { setBusyId(null); busyRef.current = null }
  }

  return (
    <>
      <PageHead
        icon={<LineIcon d={DRIVER_ICON.ongoing} />}
        tile="bg-sky-100 text-sky-700"
        group="일감"
        title="진행 중"
        count={list ? list.length : null}
        desc="수락한 운송을 단계대로 처리해요. 버튼 하나로 다음 단계로 넘어가요."
      />
      <Alert>{error}</Alert>
      {list && list.length > 0 && updatedAt && (
        <p className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-slate-500">
          <span className="relative flex h-2 w-2" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:animate-none" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          {elapsedText(Math.max(0, now - updatedAt)) === '방금' ? '방금' : `${elapsedText(now - updatedAt)} 전`} 업데이트 · 30초마다 자동
          <button type="button" onClick={load} disabled={busyId != null} className={`rounded font-semibold text-slate-700 underline underline-offset-4 hover:text-slate-900 disabled:opacity-60 ${FOCUS}`}>새로고침</button>
        </p>
      )}
      {!list && !error && <Loading />}
      {list && list.length === 0 && (
        <Empty title="진행 중인 운송이 없어요" desc="요청 찾기에서 수락할 요청을 골라 보세요."
          action={<Link to="/driver/open" className={`inline-flex h-11 items-center rounded-lg bg-indigo-700 px-5 text-[15px] font-semibold text-white hover:bg-indigo-800 ${FOCUS}`}>요청 찾기</Link>} />
      )}
      <div className="space-y-5">
        {list?.map((d) => {
          const next = NEXT[d.status]
          const idx = STEPS.findIndex(([s]) => s === d.status)
          const busy = busyId === d.dispatchId
          const toPickup = d.status === 'ASSIGNED' || d.status === 'DEPARTED' // 아직 상차 전
          return (
            <article key={d.dispatchId} className="overflow-hidden rounded-lg border border-slate-200 bg-white">
              {/* 머리: 상태 + 요금 */}
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
                <div className="min-w-0">
                  <DispatchBadge status={d.status} />
                  <p className="mt-2 text-[14px] text-slate-600">{d.companyName ?? '화주'} · 운송번호 {d.shipmentId}</p>
                  {d.plateNumber && <p className="mt-0.5 text-[14px] text-slate-600">내 차량 <b className="font-semibold text-slate-800">{d.plateNumber}</b></p>}
                </div>
                <p className="text-[24px] font-bold leading-none tabular-nums tracking-tight text-slate-900">{won(d.estimatedFee)}</p>
              </div>

              {/* 넓은 PC(1280px↑): 왼쪽 = 단계 · 지금 할 일 / 오른쪽 = 경로 · 받는 분 · 화물 (오른쪽이 비지 않게) */}
              <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,520px)]">
              <div className="xl:pb-6">
              {/* 단계: 지금 단계는 빛이 퍼지고, 다음 단계로 가는 선 위로 빛이 흐름 */}
              <ol className="grid grid-cols-4 px-3 pt-5 sm:px-6" aria-label="진행 단계">
                {STEPS.map(([s, label, key], i) => {
                  const done = i <= idx
                  const cur = i === idx
                  const nxt = i === idx + 1
                  return (
                    <li key={s} className="relative text-center" aria-current={cur ? 'step' : undefined}>
                      {i > 0 && (
                        <span className={`absolute right-1/2 top-[9px] h-0.5 w-full overflow-hidden ${done ? 'bg-indigo-600' : nxt ? 'bg-indigo-100' : 'bg-slate-200'}`} aria-hidden="true">
                          {nxt && <span className="step-flow absolute inset-0" />}
                        </span>
                      )}
                      <span
                        className={`relative z-10 mx-auto grid h-5 w-5 place-items-center rounded-full ${
                          cur ? 'bg-indigo-600 ring-4 ring-indigo-100' : done ? 'bg-indigo-600' : nxt ? 'border-2 border-indigo-300 bg-white' : 'border-2 border-slate-300 bg-white'
                        }`}
                        aria-hidden="true"
                      >
                        {cur && <span className="absolute inset-0 animate-ping rounded-full bg-indigo-500 opacity-40 motion-reduce:hidden" />}
                        {done && !cur && <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l4 4 10-10" /></svg>}
                        {nxt && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-indigo-500 motion-reduce:animate-none" />}
                      </span>
                      <span className={`mt-2 block text-[14px] font-semibold ${done ? 'text-slate-900' : nxt ? 'text-indigo-700' : 'text-slate-500'}`}>{label}</span>
                      <span className={`block text-[12px] tabular-nums ${nxt ? 'font-semibold text-indigo-600' : 'text-slate-600'}`}>
                        {d[key] ? dateTime(d[key]).split(' ')[1] : nxt ? <>{NEXT_WORD[i]}<span className="step-dots" aria-hidden="true" /></> : ' '}
                      </span>
                    </li>
                  )
                })}
              </ol>

              {/* 지금 할 일 */}
              {next && (
                <div className="mx-4 mt-5 rounded-lg bg-indigo-700 p-4 text-white sm:mx-6 sm:p-5">
                  <p className="text-[13px] font-semibold text-indigo-200">지금 할 일</p>
                  <p className="mt-0.5 text-[17px] font-bold">{next.desc}</p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => run(d, next.step, next.step === 'complete' ? '하차 완료 처리할까요? 완료 후에는 되돌릴 수 없습니다.' : null)}
                    className="mt-3 flex h-14 w-full items-center justify-center rounded-lg bg-white text-[18px] font-bold text-indigo-800 transition-colors hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-indigo-700 disabled:opacity-60 motion-reduce:transition-none"
                  >
                    {busy ? '처리 중…' : next.label}
                  </button>
                  {d.status === 'ASSIGNED' && (
                    <button type="button" className={`mt-3 w-full rounded text-[14px] font-semibold text-indigo-100 underline underline-offset-4 hover:text-white disabled:opacity-60 ${FOCUS}`} disabled={busy}
                      onClick={() => run(d, 'cancel', '배차를 취소할까요? 요청은 다시 다른 기사님께 공개됩니다.')}>배차 취소</button>
                  )}
                  {d.status !== 'ASSIGNED' && <p className="mt-2 text-center text-[13px] text-indigo-200">출발 후에는 배차를 취소할 수 없어요.</p>}
                </div>
              )}

              </div>
              {/* 오른쪽(넓은 PC): 경로 · 받는 분 · 화물 */}
              <div className="xl:border-l xl:border-slate-100 xl:pb-1">
              {/* 경로: 지금 가야 할 곳에만 길찾기 */}
              <div className="mx-5 mt-5 sm:mx-6">
                <RouteLines
                  from={d.pickupAddress}
                  to={d.deliveryAddress}
                  fromSub={`상차 ${dateTime(d.pickupAt)}`}
                  toSub={`도착 기한 ${dateTime(d.deliveryDueAt)}`}
                  fromAction={toPickup ? <MapLink addr={d.pickupAddress} /> : null}
                  toAction={!toPickup ? <MapLink addr={d.deliveryAddress} /> : null}
                />
              </div>

              {/* 받는 분 + 화물 */}
              <dl className="mt-5 border-t border-slate-100 xl:border-b-0">
                <Row label="받는 분">
                  <span className="flex flex-wrap items-center gap-3">
                    {d.receiverName ?? '-'}
                    {d.receiverPhone && (
                      <a href={`tel:${d.receiverPhone}`} className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[14px] font-semibold text-indigo-700 ring-1 ring-slate-300 hover:bg-slate-50 ${FOCUS}`}>
                        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2" /></svg>
                        전화
                      </a>
                    )}
                  </span>
                </Row>
                <Row label="운행 거리">
                  <span className="tabular-nums">
                    {num(d.distanceKm, 'km')}
                    {driveTime(d.distanceKm) && <span className="ml-2 text-[15px] font-normal text-slate-500">상차지 → 하차지 {driveTime(d.distanceKm)}</span>}
                  </span>
                </Row>
                <Row label="화물"><span className="flex flex-wrap items-center gap-3"><CargoTag type={d.cargoType} size="sm" /><span className="text-slate-600">{num(d.cargoWeight, 'kg')}</span></span></Row>
                <Row label="요청 사항">{d.memo ?? '-'}</Row>
              </dl>
              </div>
              </div>
            </article>
          )
        })}
      </div>
    </>
  )
}

/** 항목 한 줄: 라벨 고정 폭 + 값 왼쪽 정렬 */
function Row({ label, children }) {
  return (
    <div className="grid grid-cols-[88px_minmax(0,1fr)] items-center gap-3 border-b border-slate-100 px-5 py-3.5 last:border-b-0 sm:px-6">
      <dt className="text-[15px] text-slate-500">{label}</dt>
      <dd className="break-words text-[16px] font-medium text-slate-900">{children}</dd>
    </div>
  )
}
