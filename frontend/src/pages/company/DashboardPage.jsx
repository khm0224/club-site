import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { getMyRequests, getSummary } from '../../api/requestApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, Empty, FOCUS, FOCUS_IN, Loading, ShipmentBadge, SoonTag, StatusIcon, VehicleTag } from '../../components/common/ui'
import { useLayoutMe } from '../../components/verification/useLayoutMe'
import { STATUS_COLOR, dateTime, num, pickupSoon, shortAddr, vehicleLabel, won } from '../../utils/format'

/*
 * 화주 홈 — 두 판만:
 * 1. 한눈에 보기 : 상태별 건수(누르면 그 상태 목록) + 이번 달 운송비
 * 2. 최근에 신청한 운송 : 표 한 장(최근 5건) + 전체보기
 * 상태별로 더 보는 건 사이드바 "운송 관리" 메뉴가 맡는다.
 * 데이터는 그대로: getSummary() + getMyRequests({ page: 1, size: 5 })
 * 이 화면을 열어 두면 1분마다(그리고 탭이 다시 보일 때) 숫자를 다시 보고, 바뀌면 화면 안내 + (허락했다면) 브라우저 알림
 * 처음 불러오기가 실패하면 판 대신 오류 + "다시 불러오기". 이미 그려진 뒤의 확인 실패는 조용히 넘기고 다음 확인 때 다시
 */
const CAN_NOTIFY = typeof window !== 'undefined' && 'Notification' in window
const POLL_MS = 60000
const RECENT_PARAMS = { page: 1, size: 5 }
const fetchAll = () => Promise.all([getSummary(), getMyRequests(RECENT_PARAMS)])
const COUNT_KEYS = ['requested', 'assigned', 'pickedUp', 'delivered', 'completedThisMonth']
// 숫자가 늘었을 때 알려 줄 말
const CHANGE_TEXT = [
  ['assigned', '기사님이 배차를 수락했어요'],
  ['pickedUp', '운송이 시작됐어요'],
  ['delivered', '하차가 끝났어요'],
  ['completedThisMonth', '운송이 완료됐어요'],
]
export default function DashboardPage() {
  const [summary, setSummary] = useState(null)
  const [recent, setRecent] = useState(null)
  const [error, setError] = useState('')
  const [retrying, setRetrying] = useState(false)
  const navigate = useNavigate()
  const { me } = useLayoutMe()
  const locked = me != null && me.verificationStatus !== 'APPROVED' // 인증 전: 빈 화면 안내를 "인증하고 요청하기"로
  const [notice, setNotice] = useState('') // 화면 안 알림 띠
  const [perm, setPerm] = useState(() => (CAN_NOTIFY ? Notification.permission : 'denied'))
  const prev = useRef(null) // 직전 숫자 (바뀜 비교용). null = 아직 한 번도 못 불러옴
  const busy = useRef(false) // 불러오기 · 확인이 겹치지 않게

  // 현황 숫자 + 최근 요청 5건을 함께 (다시 불러오기 · 처음 실패 뒤의 확인)
  const load = useCallback(async () => {
    try {
      const [summaryRes, recentRes] = await fetchAll()
      setSummary(summaryRes.data)
      setRecent(recentRes.data.content)
      setError('')
      prev.current = summaryRes.data
    } catch (err) {
      setError(errorMessage(err))
    }
  }, [])

  // 처음 한 번 (load 와 같은 일. effect 안에서 바로 정의해야 lint 규칙을 통과)
  useEffect(() => {
    const first = async () => {
      busy.current = true
      try {
        const [summaryRes, recentRes] = await fetchAll()
        setSummary(summaryRes.data)
        setRecent(recentRes.data.content)
        prev.current = summaryRes.data
      } catch (err) {
        setError(errorMessage(err))
      } finally {
        busy.current = false
      }
    }
    first()
  }, [])

  // 숫자 확인 (탭이 안 보이면 쉼). 바뀌었으면 최근 목록도 다시 불러오고 알림
  const check = useCallback(async () => {
    if (document.hidden || busy.current) return
    busy.current = true
    try {
      if (!prev.current) {
        await load() // 처음 불러오기가 실패했으면 전체를 다시
        return
      }
      const s = (await getSummary()).data
      const before = prev.current
      if (COUNT_KEYS.every((k) => s[k] === before[k])) return
      const recentRes = await getMyRequests(RECENT_PARAMS)
      prev.current = s // 둘 다 받은 뒤에 바꿈 → 목록을 못 받으면 다음 확인 때 같은 바뀜을 다시 알림
      setSummary(s)
      setRecent(recentRes.data.content)
      const msg = CHANGE_TEXT.filter(([k]) => s[k] > before[k]).map(([, m]) => m).join(' · ') || '운송 현황이 바뀌었어요'
      setNotice(msg)
      if (CAN_NOTIFY && Notification.permission === 'granted') new Notification('화물잇다', { body: msg, icon: '/favicon.svg', tag: 'hwamul-status' })
    } catch {
      // 이미 그려진 숫자 · 목록은 그대로 두고 다음 확인 때 다시
    } finally {
      busy.current = false
    }
  }, [load])

  // 1분마다 + 탭이 다시 보일 때 바로 한 번
  useEffect(() => {
    const t = setInterval(check, POLL_MS)
    const onVisible = () => { if (!document.hidden) check() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [check])

  const retry = async () => {
    if (busy.current) return
    busy.current = true
    setRetrying(true)
    setError('') // 비웠다가 실패하면 다시 채움 → 화면 읽기 프로그램이 오류를 다시 읽음
    await load()
    setRetrying(false)
    busy.current = false
  }

  const askPermission = async () => {
    try { setPerm(await Notification.requestPermission()) } catch { setPerm('denied') }
  }

  const cells = summary && [
    { s: 'REQUESTED', label: '배차 대기', value: summary.requested, to: '/company/requests?status=REQUESTED' },
    { s: 'ASSIGNED', label: '배차 완료', value: summary.assigned, to: '/company/requests?status=ASSIGNED' },
    { s: 'IN_TRANSIT', label: '운송 중', value: summary.pickedUp, to: '/company/requests?status=PICKED_UP' },
    { s: 'COMPLETED', label: '이번 달 완료', value: summary.completedThisMonth, to: '/company/requests?status=COMPLETED' },
  ]

  return (
    <>
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[26px] font-bold tracking-[-0.02em] text-slate-900">운송 현황</h1>
        {CAN_NOTIFY && perm === 'default' && (
          <button type="button" onClick={askPermission} className={`inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-[14px] font-semibold text-slate-800 hover:bg-slate-50 ${FOCUS}`}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 004 0" /></svg>
            상태 바뀌면 알림 받기
          </button>
        )}
        {CAN_NOTIFY && perm === 'granted' && (
          <span className="inline-flex items-center gap-1.5 text-[14px] text-slate-500">
            <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
            이 창을 열어 두면 상태가 바뀔 때 알려 드려요
          </span>
        )}
      </header>
      {/* 알림 띠: 바깥 칸은 늘 그려 두고 안의 띠만 넣고 뺌 → 새 문구를 화면 읽기 프로그램이 확실히 읽음 */}
      <div role="status">
        {notice && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-indigo-200 bg-indigo-50 px-5 py-3 text-[15px] font-semibold text-indigo-900">
            {notice}
            <button type="button" onClick={() => setNotice('')} className={`rounded px-2 text-[14px] font-semibold text-indigo-700 hover:text-indigo-900 ${FOCUS}`} aria-label="알림 닫기">닫기</button>
          </div>
        )}
      </div>
      <Alert live>{error}</Alert>
      {!summary && (error || retrying) && (
        <div className="mb-5 mt-3">
          <Button variant="outline" busy={retrying} onClick={retry}>다시 불러오기</Button>
        </div>
      )}

      {/* 1. 한눈에 보기 (처음 불러오기가 실패했으면 빈 판을 그리지 않음) */}
      {(summary || !error) && (
        <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          {!summary ? <Loading /> : (
            <div className="grid grid-cols-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_minmax(0,1.3fr)]">
              {cells.map((c, i) => (
                <Link
                  key={c.label}
                  to={c.to}
                  className={`border-slate-100 px-6 py-5 transition-colors hover:bg-slate-50 motion-reduce:transition-none ${i % 2 === 0 ? 'border-r' : ''} ${i < 2 ? 'border-b lg:border-b-0' : ''} lg:border-r ${FOCUS_IN}`}
                >
                  {/* 0건이면 아이콘을 멈춤: 없는 움직임을 있는 것처럼 보이지 않게 */}
                  <p className="flex items-center gap-2 text-[15px] font-semibold text-slate-700"><StatusIcon status={c.s} className={`h-[18px] w-[18px] ${STATUS_COLOR[c.s]}`} animate={c.value > 0} />{c.label}</p>
                  <p className="mt-2 text-[32px] font-bold leading-none tabular-nums tracking-tight text-slate-900">
                    {num(c.value)}<span className="ml-1 text-[17px] font-semibold text-slate-500">건</span>
                  </p>
                </Link>
              ))}
              <div className="col-span-2 border-t border-slate-100 px-6 py-5 lg:col-span-1 lg:border-t-0">
                <p className="text-[15px] font-medium text-slate-600">이번 달 운송비</p>
                <p className="mt-2 whitespace-nowrap text-[28px] font-bold leading-none tabular-nums tracking-tight text-slate-900">{won(summary.fareThisMonth)}</p>
                <p className="mt-2 text-[13px] text-slate-500">하차 완료된 운송 기준</p>
              </div>
            </div>
          )}
        </section>
      )}

      {/* 2. 최근에 신청한 운송 */}
      {(recent || !error) && (
        <Card
          title="최근에 신청한 운송"
          className="mt-5"
          right={<Link to="/company/requests" className={`inline-flex items-center gap-1 rounded text-[15px] font-semibold text-slate-600 hover:text-slate-900 ${FOCUS}`}>전체보기<Chevron /></Link>}
        >
          {!recent && <Loading />}
          {recent && recent.length === 0 && (
            <Empty
              bare
              title="신청한 운송이 없어요"
              desc={locked ? (me.company ? '본인인증과 사업자 인증을 마치면 바로 운송을 요청할 수 있어요.' : '본인인증만 마치면 바로 운송을 요청할 수 있어요.') : '주소와 차종만 넣으면 요금이 바로 나와요.'}
              action={
                locked ? (
                  <Link to="/company/verify" className={`inline-flex h-11 items-center gap-1.5 rounded-lg bg-indigo-700 px-5 text-[15px] font-semibold text-white hover:bg-indigo-800 ${FOCUS}`}>
                    인증하고 요청하기
                  </Link>
                ) : (
                  <Link to="/company/requests/new" className={`inline-flex h-11 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-5 text-[15px] font-semibold text-slate-800 hover:bg-slate-50 ${FOCUS}`}>
                    운송 요청하기 <span aria-hidden="true">+</span>
                  </Link>
                )
              }
            />
          )}
          {recent && recent.length > 0 && (
            <>
              {/* PC(1280px~): 표. 칸 폭은 colgroup 고정, 차량 칸은 1536px 미만에서 숨겨 주소 칸 폭을 지킴 */}
              <table className="hidden w-full table-fixed text-[16px] xl:table">
                <colgroup>
                  <col className="w-24" />
                  <col className="w-32" />
                  <col className="w-36" />
                  <col className="hidden w-36 2xl:table-column" />
                  <col />
                  <col />
                  <col className="w-28" />
                  <col className="w-36" />
                </colgroup>
                <thead className="border-b border-slate-200 bg-slate-50 text-left text-[14px] text-slate-500">
                  <tr>
                    <th className="px-6 py-3 font-medium">번호</th>
                    <th className="px-4 py-3 font-medium">상태</th>
                    <th className="px-4 py-3 font-medium">상차 일시</th>
                    <th className="hidden px-4 py-3 font-medium 2xl:table-cell">차량</th>
                    <th className="px-4 py-3 font-medium">상차지</th>
                    <th className="px-4 py-3 font-medium">하차지</th>
                    <th className="px-4 py-3 font-medium">기사</th>
                    <th className="px-6 py-3 font-medium">운송비</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recent.map((r) => (
                    <tr key={r.shipmentId} onClick={() => navigate(`/company/requests/${r.shipmentId}`)} className="cursor-pointer transition-colors hover:bg-slate-50 motion-reduce:transition-none">
                      <td className="px-6 py-4 text-[14px] tabular-nums text-slate-500">
                        <Link to={`/company/requests/${r.shipmentId}`} onClick={(e) => e.stopPropagation()} className={`rounded hover:text-slate-900 ${FOCUS}`} aria-label={`${r.shipmentId}번 요청 보기`}>{r.shipmentId}</Link>
                      </td>
                      <td className="px-4 py-4"><ShipmentBadge status={r.status} />{pickupSoon(r.status, r.pickupAt) && <div className="mt-1.5"><SoonTag at={r.pickupAt} /></div>}</td>
                      <td className="whitespace-nowrap px-4 py-4 tabular-nums"><span className="font-semibold text-slate-900">{dateTime(r.pickupAt).split(' ')[0]}</span><span className="ml-1.5 text-slate-500">{dateTime(r.pickupAt).split(' ')[1]}</span></td>
                      <td className="hidden whitespace-nowrap px-4 py-4 2xl:table-cell"><VehicleTag type={r.requiredVehicleType} label={vehicleLabel(r.requiredVehicleType)} ton={num(r.requiredTonnage, '톤')} /></td>
                      <td className="truncate px-4 py-4 font-semibold text-slate-900">{shortAddr(r.pickupAddress)}</td>
                      <td className="truncate px-4 py-4 font-semibold text-slate-900">{shortAddr(r.deliveryAddress)}</td>
                      <td className="whitespace-nowrap px-4 py-4">{r.driverName ? <span className="font-semibold text-slate-900">{r.driverName}</span> : <span className="text-slate-500">배정 전</span>}</td>
                      <td className={`whitespace-nowrap px-6 py-4 text-[17px] font-bold tabular-nums tracking-tight ${r.status === 'CANCELLED' ? 'text-slate-500 line-through' : 'text-slate-900'}`}>{won(r.estimatedFare)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* 1280px 미만: 줄 목록 */}
              <ul className="divide-y divide-slate-100 xl:hidden">
                {recent.map((r) => (
                  <li key={r.shipmentId}>
                    <Link to={`/company/requests/${r.shipmentId}`} className={`block px-5 py-4 ${FOCUS_IN}`}>
                      <div className="flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-3"><span className="w-6 text-[14px] tabular-nums text-slate-500">{r.shipmentId}</span><ShipmentBadge status={r.status} /></span>
                        <b className={`text-[16px] tabular-nums ${r.status === 'CANCELLED' ? 'text-slate-500 line-through' : 'text-slate-900'}`}>{won(r.estimatedFare)}</b>
                      </div>
                      <p className="mt-2 pl-9 text-[16px] font-semibold text-slate-900">{shortAddr(r.pickupAddress)} → {shortAddr(r.deliveryAddress)}</p>
                      <p className="mt-1 pl-9 text-[14px] text-slate-600">상차 {dateTime(r.pickupAt)} · {r.driverName ?? '기사 대기'}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      )}
    </>
  )
}

/** 흰 판: 위에 제목 줄, 아래 내용 */
function Card({ title, right, className = '', children }) {
  return (
    <section className={`overflow-hidden rounded-lg border border-slate-200 bg-white ${className}`}>
      <div className="flex items-center justify-between gap-4 px-6 py-5">
        <h2 className="text-[18px] font-bold text-slate-900">{title}</h2>
        {right}
      </div>
      <div className="border-t border-slate-200">{children}</div>
    </section>
  )
}

function Chevron() {
  return <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
}
