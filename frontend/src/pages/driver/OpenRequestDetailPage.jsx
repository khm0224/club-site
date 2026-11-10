import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { acceptRequest, getOpenRequest } from '../../api/assignmentApi'
import { errorMessage } from '../../api/axios'
import { Alert, Button, CargoTag, Empty, FOCUS, InfoRow, Loading, MapLink, RouteLines, ShipmentBadge, SoonTag, VehicleTag, buttonClass } from '../../components/common/ui'
import { dateTime, driveTime, num, perKm, pickupSoon, vehicleLabel, won } from '../../utils/format'
import { useConfirm } from '../../components/common/useConfirm'

/*
 * 기사: 요청 상세 + 수락. eligibility 로 수락 가능 여부를 미리 보여줍니다.
 * 위에서 아래로: 요금(+km당) → 경로(길찾기) → 핵심 숫자 → 화물 → 수락 판단
 * 휴대폰에서는 운송비와 수락 버튼이 화면 아래(탭바 위)에 고정되어 스크롤하지 않아도 누를 수 있다.
 * 데이터: getOpenRequest(id) / acceptRequest(id) 그대로
 * - 수락 실패: 오류 안내(오른쪽 판)로 스크롤 + 포커스 (휴대폰에선 판이 맨 아래라 안 보이므로)
 * - 수락 못 할 때 버튼 글자가 이유를 말함, 화면 읽기 프로그램은 aria-describedby 로 조건 목록까지 읽음
 * - 처음 불러오기 실패: 오류 + 다시 불러오기 (+ 위 "요청 찾기" 링크는 늘 보임)
 * - 404 (M5: 마감 · 남의 배차 · 없는 번호를 서버가 구분하지 않음): "이미 마감되었거나 볼 수 없는 요청" + 요청 찾기 링크 (다시 불러오기 없음)
 */
export default function OpenRequestDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [confirm, confirmDialog] = useConfirm()
  // 불러온 결과를 id 와 같이 둠 → 주소의 id 가 바뀌면 이전 요청을 새 id 아래에 보여 주지 않음
  // gone = 서버 404 (마감 · 볼 수 없음)
  const [loaded, setLoaded] = useState({ id: null, data: null, error: '', gone: false })
  const [acceptError, setAcceptError] = useState('')
  const [busy, setBusy] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const errRef = useRef(null)
  const titleRef = useRef(null)
  const data = loaded.id === id ? loaded.data : null
  const loadError = loaded.id === id ? loaded.error : ''
  const gone = loaded.id === id && loaded.gone

  // 처음·주소 바뀔 때 불러오기 (늦게 온 이전 응답은 버림)
  useEffect(() => {
    let alive = true
    getOpenRequest(id)
      .then((res) => alive && setLoaded({ id, data: res.data, error: '' }))
      .catch((err) => alive && setLoaded(failed(id, err)))
    return () => { alive = false }
  }, [id])

  // 다시 불러오기: 오류를 비웠다가 실패하면 다시 채움 → 화면 읽기 프로그램이 오류를 다시 읽음
  // 성공하면 누른 버튼이 사라지므로 포커스를 제목(h1)으로
  const retry = async () => {
    if (retrying) return
    setRetrying(true)
    setLoaded({ id, data: null, error: '' })
    try {
      const res = await getOpenRequest(id)
      setLoaded({ id, data: res.data, error: '' })
      requestAnimationFrame(() => titleRef.current?.focus())
    } catch (err) {
      setLoaded(failed(id, err))
    } finally {
      setRetrying(false)
    }
  }

  const onAccept = async (ev) => {
    const trigger = ev.currentTarget // 버튼이 둘(휴대폰 아래 바 · PC 판)이라 누른 쪽으로 포커스를 돌려줌
    const ok = await confirm({
      title: '이 요청을 수락할까요?',
      desc: '수락하면 바로 진행 중으로 넘어가요.',
      rows: [['운송비', won(data.estimatedFare)], ['출발', data.pickupAddress], ['도착', data.deliveryAddress], ['상차', dateTime(data.pickupAt)]],
      okLabel: '수락하기',
    })
    // 확인 판이 닫히며 포커스가 body 로 빠지지 않게. 판이 아직 열려(모달) 있어서 다음 프레임에
    requestAnimationFrame(() => { if (!errRef.current?.contains(document.activeElement)) trigger.focus({ preventScroll: true }) })
    if (!ok) return
    setBusy(true)
    setAcceptError('')
    try {
      await acceptRequest(id)
      navigate('/driver/ongoing', { replace: true })
    } catch (err) {
      setAcceptError(errorMessage(err)) // 409: 다른 기사가 먼저 수락
      // 최신 상태 다시 보기. 실패해도 수락 오류는 그대로 둠 (네트워크 오류로 덮지 않음)
      try {
        const res = await getOpenRequest(id)
        setLoaded({ id, data: res.data, error: '' })
      } catch (e2) {
        // 다른 기사가 가져가 이제 볼 수 없으면(404) 마감 안내로. 그 밖의 오류는 수락 오류가 더 중요
        if (isGone(e2)) { setBusy(false); setLoaded(failed(id, e2)); return }
      }
      setBusy(false)
      // 오류 안내로 스크롤 (움직임 줄이기면 바로) + 포커스. 휴대폰에선 안내가 화면 맨 아래에 있음
      requestAnimationFrame(() => {
        const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        errRef.current?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' })
        errRef.current?.focus({ preventScroll: true })
      })
    }
  }

  const back = (
    <Link to="/driver/open" className={`mb-4 inline-flex items-center gap-1 rounded text-[15px] font-semibold text-slate-600 hover:text-slate-900 ${FOCUS}`}>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
      요청 찾기
    </Link>
  )

  if (!data && gone) {
    return (
      <div>
        <h1 className="sr-only">요청 상세</h1>
        {back}
        <Empty title="이미 마감되었거나 볼 수 없는 요청이에요" desc="다른 공고를 찾아보세요."
          action={<Link to="/driver/open" className={buttonClass('outline')}>요청 찾기</Link>} />
      </div>
    )
  }

  if (!data) {
    if (!loadError && !retrying) return <>{back}<Loading /></>
    return (
      <div>
        <h1 className="sr-only">요청 상세</h1>
        {back}
        <Alert live>{loadError}</Alert>
        <div className="mt-3">
          <Button variant="outline" busy={retrying} onClick={retry}>다시 불러오기</Button>
        </div>
      </div>
    )
  }

  const elig = data.eligibility // 응답에 수락 조건이 빠지면 null → "확인하지 못했어요" 한 줄
  const e = elig ?? {}
  const open = data.status === 'REQUESTED'
  // 누를 수 없을 때 버튼 글자가 이유를 말함 (오른쪽 판 체크와 같은 순서 · 같은 말)
  // 순서는 서버 검사(EligibilityService.evaluate)와 같음: 상차 지남 → 인증 → 운행 → 면허 → 진행 중 3건 → 시간 겹침 → 차량
  // 새 칸(licenseValid · scheduleConflict · pickupPassed)은 예전 서버엔 없을 수 있어서 === 로만 봄
  const tooMany = !e.canAccept && (e.blockedReason ?? '').startsWith('진행 중인 운송이')
  const blocked = !open ? '이미 배차된 요청이에요'
    : !elig ? '수락 조건을 확인하지 못했어요'
    : e.pickupPassed === true ? '상차 시각이 지났어요'
    : !e.verified ? '기사 인증이 필요해요'
    : !e.drivable ? '운행이 꺼져 있어요'
    : e.licenseValid === false ? '면허 갱신이 필요해요'
    : tooMany ? '진행 중인 운송이 꽉 찼어요'
    : e.scheduleConflict === true ? '다른 운송과 시간이 겹쳐요'
    : !e.hasSuitableVehicle ? '맞는 차량이 없어요'
    : !e.canAccept ? (e.blockedReason || '지금은 수락할 수 없어요')
    : ''
  // 일정 줄: 서버 첫 실패 사유가 일정 문제면 그 문장(날짜 · 시각 포함)을 그대로
  const scheduleBad = tooMany || e.scheduleConflict === true
  const scheduleText = !scheduleBad ? '겹치는 운송이 없어요'
    : tooMany || (e.blockedReason ?? '').includes('시간이 겹칩니다') ? e.blockedReason
    : '다른 운송과 3시간 안으로 시간이 겹쳐요'
  const label = blocked || (busy ? '수락 중…' : '이 요청 수락하기')
  const unit = perKm(data.estimatedFare, data.distanceKm) // 목록과 같은 기준 (5km 미만은 숨김)
  const area = (addr) => (addr ?? '-').split(' ').slice(0, 2).join(' ') // RouteLines 와 같은 시 · 구
  const descId = 'accept-checks'

  return (
    <div className="pb-28 lg:pb-0">
      {confirmDialog}
      <h1 ref={titleRef} tabIndex={-1} className="sr-only outline-none">{area(data.pickupAddress)} → {area(data.deliveryAddress)} 요청</h1>
      {back}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6">
        <div className="space-y-4">
          {/* 요금 + 경로 */}
          <section className="rounded-lg border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[14px] text-slate-600">{data.companyName ?? '화주'} · 요청번호 {data.shipmentId}</p>
              <span className="flex items-center"><ShipmentBadge status={data.status} />{pickupSoon(data.status, data.pickupAt) && <SoonTag at={data.pickupAt} />}</span>
            </div>
            <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <p className="text-[34px] font-bold leading-none tracking-tight tabular-nums text-slate-900">{won(data.estimatedFare)}</p>
              {unit && <p className="text-[15px] font-semibold tabular-nums text-indigo-700">km당 {num(unit)}원</p>}
            </div>

            <div className="mt-6">
              <RouteLines
                size="lg"
                from={data.pickupAddress}
                to={data.deliveryAddress}
                fromSub={`출발 · 상차 ${dateTime(data.pickupAt)}`}
                toSub={`도착 · 기한 ${dateTime(data.deliveryDueAt)}`}
                fromAction={<MapLink addr={data.pickupAddress} />}
                toAction={<MapLink addr={data.deliveryAddress} />}
              />
            </div>

            {/* 핵심 숫자 3칸 */}
            <dl className="mt-6 grid grid-cols-3 divide-x divide-slate-200 rounded-lg bg-page py-3 text-center">
              <Fact label="거리" value={num(data.distanceKm, 'km')} sub={driveTime(data.distanceKm)} />
              <Fact label="필요 차량" value={`${vehicleLabel(data.requiredVehicleType)} ${num(data.requiredTonnage, '톤')}`} />
              <Fact label="무게" value={num(data.cargoWeightKg, 'kg')} />
            </dl>
          </section>

          {/* 화물 */}
          <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <h2 className="border-b border-slate-100 px-5 py-4 text-[17px] font-bold text-slate-900 sm:px-6">화물</h2>
            <dl>
              <InfoRow w={88} label="종류"><CargoTag type={data.cargoType} temperature={data.cargoTemperature} fragile={data.fragile} size="sm" /></InfoRow>
              <InfoRow w={88} label="필요 차량"><VehicleTag type={data.requiredVehicleType} label={vehicleLabel(data.requiredVehicleType)} ton={num(data.requiredTonnage, '톤 이상')} /></InfoRow>
              <InfoRow w={88} label="요청 사항">{data.notes}</InfoRow>
            </dl>
            <p className="border-t border-slate-100 px-5 py-3 text-[13px] text-slate-500 sm:px-6">받는 분 연락처는 수락한 뒤에 보여요.</p>
          </section>
        </div>

        {/* 수락 판단: 내가 받을 수 있는지 + 버튼 */}
        <aside className="space-y-4 lg:sticky lg:top-8 lg:self-start">
          <section className={`rounded-lg border p-5 sm:p-6 ${e.canAccept && open ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200 bg-white'}`}>
            <h2 className="text-[17px] font-bold text-slate-900">{e.canAccept && open ? '수락할 수 있어요' : '수락 전에 확인해 주세요'}</h2>
            {!elig ? (
              <p id={descId} className="mt-3 text-[15px] text-slate-700">수락 조건을 확인하지 못했어요</p>
            ) : (
              <>
                <ul id={descId} className="mt-3 space-y-2.5 text-[15px]">
                  {e.pickupPassed === true && <Check ok={false} text="상차 시각이 지난 요청이에요" />}
                  <Check ok={e.verified} text={e.verified ? '기사 인증을 마쳤어요' : '기사 인증이 필요해요'} />
                  <Check ok={e.drivable} text={e.drivable ? '운행 가능 상태예요' : '운행이 꺼져 있어요. 요청 찾기 맨 위에서 켤 수 있어요'} />
                  {e.licenseValid !== undefined && (
                    <Check ok={e.licenseValid} text={e.licenseValid ? '면허 유효기간이 남아 있어요' : '면허 유효기간이 지났어요. 기사 인증에서 면허를 갱신해 주세요'} />
                  )}
                  {e.scheduleConflict !== undefined && <Check ok={!scheduleBad} text={scheduleText} />}
                  <Check ok={e.hasSuitableVehicle} text={!e.hasSuitableVehicle ? '조건에 맞는 승인된 운행 가능 차량이 없어요' : e.suitablePlateNumber ? `조건에 맞는 차량 ${e.suitablePlateNumber}` : '조건에 맞는 차량이 있어요'} />
                </ul>
                {!e.verified || e.licenseValid === false ? (
                  <Link to="/driver/verify" className={`mt-3 inline-block rounded text-[15px] font-semibold text-indigo-700 underline underline-offset-4 ${FOCUS}`}>{!e.verified ? '기사 인증하러 가기' : '면허 갱신하러 가기'}</Link>
                ) : (!e.hasSuitableVehicle || !e.drivable) && (
                  <Link to={!e.hasSuitableVehicle ? '/driver/vehicles/new' : '/driver/open'} className={`mt-3 inline-block rounded text-[15px] font-semibold text-indigo-700 underline underline-offset-4 ${FOCUS}`}>
                    {!e.hasSuitableVehicle ? '맞는 차량 등록하러 가기' : '운행 상태 켜러 가기'}
                  </Link>
                )}
              </>
            )}
            {/* 수락 실패 안내: 늘 그려 두는 live 칸. 실패하면 여기로 스크롤 + 포커스 */}
            <div ref={errRef} tabIndex={-1} className="scroll-mt-20 rounded-lg outline-none">
              <Alert live className="mt-4">{acceptError}</Alert>
            </div>

            {/* PC: 카드 안 버튼 */}
            <Button size="lg" className="mt-4 hidden h-14 w-full text-[17px] lg:flex" onClick={onAccept} busy={busy} disabled={!!blocked} aria-describedby={descId}>{label}</Button>
          </section>
        </aside>
      </div>

      {/* 휴대폰: 탭바 위에 고정된 운송비 + 수락 버튼 */}
      <div className="fixed inset-x-0 bottom-16 z-10 border-t border-slate-200 bg-white px-4 py-3 lg:hidden">
        <div className="mx-auto flex max-w-5xl items-center gap-4">
          <div className="shrink-0">
            <p className="text-[12px] text-slate-600">운송비</p>
            <p className="text-[20px] font-bold leading-tight tabular-nums text-slate-900">{won(data.estimatedFare)}</p>
          </div>
          <Button size="lg" className="h-13 flex-1 text-[16px]" onClick={onAccept} busy={busy} disabled={!!blocked} aria-describedby={descId}>{label}</Button>
        </div>
      </div>
    </div>
  )
}

function Fact({ label, value, sub }) {
  return (
    <div className="px-2">
      <dt className="text-[12px] text-slate-600">{label}</dt>
      <dd className="mt-0.5 text-[15px] font-bold tabular-nums text-slate-900">
        {value}
        {sub && <span className="mt-0.5 block text-[12px] font-medium text-slate-500">{sub} 운행</span>}
      </dd>
    </div>
  )
}

function Check({ ok, text }) {
  return (
    <li className="flex items-start gap-2.5">
      <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-white ${ok ? 'bg-emerald-600' : 'bg-rose-600'}`} aria-hidden="true">
        {ok ? (
          <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l4 4 10-10" /></svg>
        ) : (
          <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round"><path d="M12 7v6M12 17h.01" /></svg>
        )}
      </span>
      <span className={ok ? 'text-slate-900' : 'font-semibold text-rose-700'}>
        <span className="sr-only">{ok ? '충족: ' : '미충족: '}</span>
        {text}
      </span>
    </li>
  )
}

const isGone = (err) => err?.response?.status === 404
/** 불러오기 실패 → 404 면 마감 안내, 그 밖은 오류 + 다시 불러오기 */
const failed = (id, err) => ({ id, data: null, error: isGone(err) ? '' : errorMessage(err), gone: isGone(err) })
