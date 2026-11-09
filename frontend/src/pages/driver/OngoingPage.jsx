import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { changeAssignment, getCurrentAssignments } from '../../api/assignmentApi'
import { errorMessage } from '../../api/axios'
import { Alert, AssignmentBadge, CargoTag, Empty, FOCUS, InfoRow, LineIcon, Loading, MapLink, PageHead, RouteLines } from '../../components/common/ui'
import { DRIVER_ICON } from '../../utils/driverIcons'
import { dateTime, dayLabel, driveTime, elapsedText, num, toMs, won } from '../../utils/format'
import { useConfirm } from '../../components/common/useConfirm'

/*
 * 기사: 진행 중인 운송. 버튼 하나로 다음 단계(출발 → 상차 → 하차)로 넘깁니다.
 * 운행 중에 보는 화면이라 "지금 할 일" 판을 단계 바로 아래, 크게 둔다.
 * 지금 가야 할 곳(상차 전이면 상차지, 상차 뒤면 하차지)에 길찾기 버튼.
 * 30초마다 조용히 다시 불러옴(화주 취소 등 반영). 탭이 안 보이거나 버튼 처리 중이면 쉼, 화면에 돌아오면 바로 한 번
 * 맨 위 "오늘 할 일" 요약 띠: 진행 중 건수 · 오늘 상차 · 다음 일정 · 운송비 합계 (받아 온 목록으로 계산, 추가 호출 없음)
 * 넓은 PC에선 카드 안을 두 칸으로 (왼쪽 할 일 / 오른쪽 경로 · 정보)
 * 데이터: getCurrentAssignments() / changeAssignment(id, step) 그대로
 */
// 키 = 배차 상태 (assignmentStatus). ver18: 확정 = ACCEPTED, 하차 완료 = DELIVERED (화주 완료 확인은 P4)
const NEXT = {
  ACCEPTED: { step: 'depart', label: '출발하기', desc: '상차지로 출발할 때 눌러 주세요.' },
  DEPARTED: { step: 'pickup', label: '상차 완료', desc: '짐을 다 실었으면 눌러 주세요.' },
  PICKED_UP: { step: 'complete', label: '하차 완료', desc: '하차지에 짐을 내렸으면 눌러 주세요.' },
}
const STEPS = [['ACCEPTED', '수락', 'acceptedAt'], ['DEPARTED', '출발', 'departedAt'], ['PICKED_UP', '상차', 'pickedUpAt'], ['DELIVERED', '하차', 'deliveredAt']]
// 다음 단계 아래에 쓰는 지금 하는 일
const NEXT_WORD = ['', '출발 준비 중', '상차지로 가는 중', '하차지로 가는 중']
// 최근에 수락한 운송이 맨 위 (빈 응답이어도 깨지지 않게)
// 받은 시각 (렌더 밖에서만 부름)
const stamp = () => Date.now()
const newestFirst = (arr) => [...(Array.isArray(arr) ? arr : [])].sort((a, b) => b.shipmentAssignmentId - a.shipmentAssignmentId)

export default function OngoingPage() {
  const [list, setList] = useState(null)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [updatedAt, setUpdatedAt] = useState(null)
  const [now, setNow] = useState(() => Date.now())
  const [confirm, confirmDialog] = useConfirm()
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

  // ask: 확인 판 내용 (없으면 바로 실행)
  const run = async (d, step, ask) => {
    if (ask && !(await confirm(ask))) return
    setBusyId(d.shipmentAssignmentId)
    busyRef.current = d.shipmentAssignmentId
    setError('')
    try { await changeAssignment(d.shipmentAssignmentId, step); await load() } catch (err) { setError(errorMessage(err)) } finally { setBusyId(null); busyRef.current = null }
  }

  return (
    <>
      {confirmDialog}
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
      {list && list.length > 0 && <TodaySummary list={list} />}
      {!list && !error && <Loading />}
      {list && list.length === 0 && (
        <Empty title="진행 중인 운송이 없어요" desc="요청 찾기에서 수락할 요청을 골라 보세요."
          action={<Link to="/driver/open" className={`inline-flex h-11 items-center rounded-lg bg-indigo-700 px-5 text-[15px] font-semibold text-white hover:bg-indigo-800 ${FOCUS}`}>요청 찾기</Link>} />
      )}
      <div className="space-y-5">
        {list?.map((d) => {
          const next = NEXT[d.assignmentStatus]
          const idx = STEPS.findIndex(([s]) => s === d.assignmentStatus)
          const busy = busyId === d.shipmentAssignmentId
          const toPickup = d.assignmentStatus === 'ACCEPTED' || d.assignmentStatus === 'DEPARTED' // 아직 상차 전
          return (
            <article key={d.shipmentAssignmentId} className="overflow-hidden rounded-lg border border-slate-200 bg-white">
              {/* 머리: 상태 + 요금 */}
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
                <div className="min-w-0">
                  <AssignmentBadge status={d.assignmentStatus} />
                  <p className="mt-2 text-[14px] text-slate-600">{d.companyName ?? '화주'} · 운송번호 {d.shipmentId}</p>
                  {d.plateNumber && <p className="mt-0.5 text-[14px] text-slate-600">내 차량 <b className="font-semibold text-slate-800">{d.plateNumber}</b></p>}
                </div>
                <p className="text-[24px] font-bold leading-none tabular-nums tracking-tight text-slate-900">{won(d.estimatedFare)}</p>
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
                    onClick={() => run(d, next.step, next.step === 'complete' ? { title: '하차 완료 처리할까요?', desc: '짐을 다 내렸는지 확인해 주세요. 완료하면 되돌릴 수 없어요.', rows: [['하차지', d.deliveryAddress], ['받는 분', d.deliveryContactName ?? '-']], okLabel: '하차 완료' } : null)}
                    className="mt-3 flex h-14 w-full items-center justify-center rounded-lg bg-white text-[18px] font-bold text-indigo-800 transition-colors hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-indigo-700 disabled:opacity-60 motion-reduce:transition-none"
                  >
                    {busy ? '처리 중…' : next.label}
                  </button>
                  {d.assignmentStatus === 'ACCEPTED' && (
                    <button type="button" className={`mt-3 w-full rounded text-[14px] font-semibold text-indigo-100 underline underline-offset-4 hover:text-white disabled:opacity-60 ${FOCUS}`} disabled={busy}
                      onClick={() => run(d, 'cancel', { title: '배차를 취소할까요?', desc: '이 요청은 다시 다른 기사님께 공개돼요.', okLabel: '배차 취소', cancelLabel: '돌아가기', danger: true })}>배차 취소</button>
                  )}
                  {d.assignmentStatus !== 'ACCEPTED' && <p className="mt-2 text-center text-[13px] text-indigo-200">출발 후에는 배차를 취소할 수 없어요.</p>}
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
                <InfoRow w={88} label="받는 분">
                  <span className="flex flex-wrap items-center gap-3">
                    {d.deliveryContactName ?? '-'}
                    {d.deliveryContactPhone && (
                      <a href={`tel:${d.deliveryContactPhone}`} className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[14px] font-semibold text-indigo-700 ring-1 ring-slate-300 hover:bg-slate-50 ${FOCUS}`}>
                        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2" /></svg>
                        전화
                      </a>
                    )}
                  </span>
                </InfoRow>
                <InfoRow w={88} label="운행 거리">
                  <span className="tabular-nums">
                    {num(d.distanceKm, 'km')}
                    {driveTime(d.distanceKm) && <span className="ml-2 text-[15px] font-normal text-slate-500">상차지 → 하차지 {driveTime(d.distanceKm)}</span>}
                  </span>
                </InfoRow>
                <InfoRow w={88} label="화물"><span className="flex flex-wrap items-center gap-3"><CargoTag type={d.cargoType} temperature={d.cargoTemperature} fragile={d.fragile} size="sm" /><span className="text-slate-600">{num(d.cargoWeightKg, 'kg')}</span></span></InfoRow>
                <InfoRow w={88} label="요청 사항">{d.notes ?? '-'}</InfoRow>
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

/**
 * 오늘 할 일 요약 띠 — 지금 들고 있는 일감만으로 계산
 * 다음 일정: 상차 전이면 상차 시각, 상차 뒤면 도착 기한 중 가장 이른 것
 * 운송비 합계는 화주가 낸 운송비 기준 (기사 지급액과 다를 수 있어 "운송비"로 표시)
 */
function TodaySummary({ list }) {
  const beforePickup = (d) => d.assignmentStatus === 'ACCEPTED' || d.assignmentStatus === 'DEPARTED'
  const todayPickups = list.filter((d) => beforePickup(d) && dayLabel(d.pickupAt).today).length
  const nexts = list
    .map((d) => ({ d, at: beforePickup(d) ? d.pickupAt : d.deliveryDueAt, kind: beforePickup(d) ? '상차' : '도착 기한' }))
    .filter((x) => toMs(x.at) != null)
    .sort((a, b) => toMs(a.at) - toMs(b.at))
  const next = nexts[0]
  const total = list.reduce((sum, d) => sum + (d.estimatedFare ?? 0), 0)
  const cells = [
    ['진행 중', `${list.length}건`],
    ['오늘 상차', `${todayPickups}건`],
    ['다음 일정', next ? `${dayLabel(next.at).text} ${dateTime(next.at).split(' ')[1] ?? ''} ${next.kind}` : '-'],
    ['운송비 합계', won(total)],
  ]
  return (
    <section aria-label="오늘 할 일 요약" className="mb-5 grid grid-cols-2 overflow-hidden rounded-lg border border-slate-200 bg-white lg:grid-cols-4">
      {cells.map(([k, v], i) => (
        <div key={k} className={`px-5 py-4 ${i % 2 ? 'border-l border-slate-100' : ''} ${i >= 2 ? 'border-t border-slate-100 lg:border-t-0' : ''} ${i === 2 ? 'lg:border-l' : ''}`}>
          <p className="text-[13px] font-medium text-slate-500">{k}</p>
          <p className={`mt-1 truncate font-bold tabular-nums text-slate-900 ${i === 2 ? 'text-[16px] sm:text-[17px]' : 'text-[20px]'}`}>{v}</p>
        </div>
      ))}
    </section>
  )
}
