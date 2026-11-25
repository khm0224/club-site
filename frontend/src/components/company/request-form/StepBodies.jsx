import { useId } from 'react'
import { FOCUS, Field, Input, Segment, Textarea } from '../../common/ui'
import { PAYMENT_METHODS, TONNAGES, fullDateTime, num, won } from '../../../utils/format'
import { resolveReturnSettings } from '../../../utils/vehicleReturnSettings'
import { requestVehicleLabel, requestVehicleOptions } from '../../../utils/vehicleConditions'
import { NOTES_MAX, STEP_TITLES, TITLE_MAX, priceDiffText } from '../../../utils/requestSteps'
import { EASE_COLOR, officeBtn } from '../office'
import { QuoteStatus, VehiclePlanList } from './QuotePanel'
import { CheckRow, CountStepper, FieldError, Key, Notice, StepError } from './formParts'
import { NOTE, NOTE_SUB, SELECT, fieldError } from './formStyles'
import ScheduleTimeField from './ScheduleTimeField'

/* 운송 요청 등록 3 ~ 6단계 안쪽. 상태 · 검사는 페이지가 가지고, 여기는 그리기와 바꾸기 호출만 */

// datetime-local 의 min 값: 지금 + n분 (yyyy-MM-ddTHH:mm, 이 브라우저 시간대)
const localMin = (plusMinutes) => {
  const d = new Date(Date.now() + plusMinutes * 60000)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

/** 3단계 언제: 상차 희망 시각 · 도착/복귀 기한 · 경유 예정 시각 · 긴급 */
export function ScheduleStep({ form, onChange, stopIds, roundTrip, urgent, autoUrgent, onUrgent, errors, timing, onReloadTiming }) {
  const urgentNoteId = useId()
  const autoNoteId = useId()
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field skin="office" label="상차 희망 시각" required hint="지금부터 1시간 이후로 골라 주세요." {...fieldError(errors, 'pickupAt')}>
          <Input name="pickupAt" data-field="pickupAt" type="datetime-local" min={localMin(60)} value={form.pickupAt} onChange={onChange} required />
        </Field>
        {stopIds.map((id, index) => <ScheduleTimeField key={id} name={id + 'ScheduledAt'} label={`경유지 ${index + 1} 예정 시각`}
          value={form[id + 'ScheduledAt'] || ''} automatic={timing?.data?.stops[index]?.value} minimum={timing?.data?.stops[index]?.minimumAt}
          loading={timing?.loading} onChange={onChange} error={errors.get(id + 'ScheduledAt')} />)}
        <ScheduleTimeField name="deliveryAt" label={roundTrip ? '납품지 예상 하차 시각' : '예상 하차 시각'}
          value={form.deliveryAt || ''} automatic={timing?.data?.delivery?.value} minimum={timing?.data?.delivery?.minimumAt}
          loading={timing?.loading} onChange={onChange} error={errors.get('deliveryAt')} />
        {roundTrip && <Field skin="office" label="복귀 기한" {...fieldError(errors, 'deliveryDueAt')}>
          <Input name="deliveryDueAt" data-field="deliveryDueAt" type="datetime-local" value={form.deliveryDueAt} onChange={onChange} />
        </Field>}
      </div>
      {timing?.error && <div className="mt-3 flex flex-wrap items-center gap-3"><Notice tone="error">예상 시간 계산 실패: {timing.error}</Notice><button type="button" className={officeBtn('outline')} onClick={onReloadTiming}>경로·견적 다시 조회</button></div>}
      {/* 설명은 라벨 밖에 두고 aria-describedby 로 이어 이름은 "긴급 운송"만 */}
      {autoUrgent && <CheckRow checked disabled noteId={autoNoteId}
        note="상차까지 12시간 이내라 자동으로 긴급 모집해요. 자동 전환으로 운송비가 추가되지는 않아요.">긴급 모집 (자동)</CheckRow>}
      <CheckRow checked={urgent} onChange={onUrgent} noteId={urgentNoteId}
        note="선택하면 기본 · 거리 · 톤수 요금의 20%가 더해지고, 기사님 목록에서 우선 노출해요.">{autoUrgent ? '긴급 할증 요청 (선택)' : '긴급 운송 (할증 선택)'}</CheckRow>
      <Notice>일반 모집은 상차 12시간 전까지 진행해요. 이후에는 긴급 모집으로 전환하고, 상차 시각까지 기사 수락이 없으면 자동 취소해요.</Notice>
    </>
  )
}

/*
 * 추천의 근거 한 줄 (원래 3번 칸 맨 위 추천 줄의 문구). 추천안 카드 안에, 25톤으로도 안 되는 두 경우는 카드 없이 이 안내만
 * 입력마다 읽히지 않게 role 없는 문단
 */
// [사실, 다음 할 일]. 카드 안에서는 한 문단(adviceText), 추천안이 없을 때는 주의 판의 두 줄
function adviceParts(advice) {
  if (!advice) return null
  if (advice.kind === 'tonnage') return [`1대에 실리는 최대 무게 ${num(advice.kg)} kg 기준이에요.`, '부피가 크면 한 단계 큰 차를 골라 주세요.']
  if (advice.kind === 'split') return ['1대에 다 실을 수 없어요.', `${advice.count}대 이상으로 나눠 주세요.`]
  if (advice.kind === 'unsplittable') return ['1대에 실을 수 없는 화물이 있어요.', '화물을 나눠 따로 등록해 주세요.']
  return ['25톤을 넘어요.', '화물을 나눠 따로 등록해 주세요.']
}
const adviceText = (advice) => adviceParts(advice)?.join(' ') ?? null
const specText = (option, temperature) => `${option.count}대 · ${option.tonnage}톤 · ${requestVehicleLabel(option.vehicleType, temperature)}`

// 차이 문구(requestSteps.priceDiffText, 문구 그대로) 안의 금액만 굵게
const keyAmount = (text) => text.split(/([\d,]+원)/).map((part, i) => (i % 2 ? <Key key={i}>{part}</Key> : part))

// 카드 한 장의 운송비 자리: 금액 + 차이 / 조회 중 / 실패 / 만료 / 입력 전 / (불가능한 안은) 이유
function CardPrice({ card, diff, problem }) {
  // 고를 수 없는 이유 = 칸 아래 오류와 같은 문구 그대로
  if (problem) return <Notice tone="error">{problem}</Notice>
  if (card.state === 'ok') {
    return (
      <>
        <span className="block text-[20px] font-bold leading-tight tabular-nums text-gray-900">{won(card.quote.fee.total)}</span>
        {diff && <span className={`block text-[15px] leading-6 tabular-nums ${diff.endsWith('적어요') ? 'font-medium text-indigo-800 [&_b]:text-inherit' : 'text-gray-700'}`}>{keyAmount(diff)}</span>}
      </>
    )
  }
  if (card.state === 'loading') return <Notice icon="clock">견적 조회 중…</Notice>
  if (card.state === 'error') return <Notice tone="error" detail="견적을 다시 조회해 주세요.">견적을 불러오지 못했어요.</Notice>
  if (card.state === 'expired') return <Notice tone="warn" detail="고르면 다시 조회해요.">견적이 만료됐어요.</Notice>
  if (card.state === 'waiting') return <Notice>주소와 화물을 입력하면 견적을 조회해요.</Notice>
  return null
}

// 카드 안 차량별 한 줄: 1번 · 286.4 km · 412,000원
function CardRows({ card }) {
  if (card.state !== 'ok') return null
  return (
    <ul className="divide-y divide-gray-200 border-t border-gray-200 text-[14px] tabular-nums text-gray-700">
      {card.quote.vehicles.map((v) => (
        <li key={v.vehicleNumber} className="flex justify-between gap-2 py-1.5">
          <span>{v.vehicleNumber}번 · {v.distanceKm} km</span><span className="font-semibold text-gray-900">{won(v.fee.total)}</span>
        </li>
      ))}
    </ul>
  )
}

/** 고를 수 있는 안 한 장 (native radio). 고를 수 없으면(불가능한 직접 정한 안) disabled + 이유 */
function OptionCard({ name, title, option, temperature, selected, disabled, reason, problem, card, diff, onSelect, pickLabel }) {
  const titleId = useId()
  const detailId = useId()
  return (
    <label className={`flex min-w-0 flex-col gap-2.5 rounded-xl border p-4 ${EASE_COLOR} ${selected ? 'border-indigo-700 bg-indigo-50 ring-1 ring-indigo-700'
      : disabled ? 'cursor-not-allowed border-gray-200 bg-gray-50' : 'cursor-pointer border-gray-300 bg-white hover:bg-gray-50'}`}>
      <span className="flex min-h-6 items-center gap-2.5">
        <input type="radio" name={name} checked={selected} disabled={disabled} onChange={onSelect}
          aria-labelledby={titleId} aria-describedby={detailId} className={`size-[18px] shrink-0 accent-indigo-700 ${FOCUS}`} />
        <span id={titleId} className="text-[15px] font-bold text-gray-900">{title}</span>
        <span className={`ml-auto shrink-0 text-[14px] font-semibold ${selected ? 'text-indigo-800' : disabled ? 'text-gray-600' : 'text-gray-800'}`} aria-hidden="true">
          {selected ? '고른 안' : disabled ? '고를 수 없음' : pickLabel}
        </span>
      </span>
      <span id={detailId} className="block space-y-1 pl-7">
        <span className="block text-[14px] font-semibold text-gray-800">{specText(option, temperature)}</span>
        {reason && <span className={`block ${NOTE} tabular-nums`}>{reason}</span>}
        <CardPrice card={card} diff={diff} problem={problem} />
      </span>
      {!problem && <span className="block pl-7"><CardRows card={card} /></span>}
    </label>
  )
}

/**
 * 4단계 차량 구성: 추천안 · 직접 정한 안 카드 → 직접 정하기 설정(대수 · 차종 · 톤수) → 함께 운송 → 견적 상태 · 차량별 경로와 예상 운송비
 * 카드를 골라도 직접 정하기 설정 값은 그대로. 설정을 바꾸면 페이지가 직접 정한 안으로 바꿈
 */
export function VehicleStep({ form, mine, recommended, same, useRecommended, baseAdvice, mineProblems, cards, onChoose, choiceNote,
  onMineCount, onMineTonnage, onMineType, sharedLoad, onSharedLoad, errors, quote, fee, roundTrip, providedRows, quoteState, onReloadQuote }) {
  const radioName = useId()
  const countErrorId = useId()
  const tonnageErrorId = useId()
  const mineImpossible = mineProblems.size > 0
  // 칸 아래 줄: 직접 정한 안을 쓰는 중이면 4단계 오류(막음), 아니면 같은 문구를 안내로만
  const countError = (!useRecommended && errors?.get('vehicleCount')) || mineProblems.get('vehicleCount')
  const tonnageError = (!useRecommended && errors?.get('requiredTonnage')) || mineProblems.get('requiredTonnage')
  const typeError = (!useRecommended && errors?.get('requiredVehicleType')) || mineProblems.get('requiredVehicleType')
  const totalOf = (card) => (card.state === 'ok' ? card.quote.fee.total : null)
  const recTotal = totalOf(cards.recommended)
  const mineTotal = mineImpossible ? null : totalOf(cards.mine)
  return (
    <>
      {/* 25톤으로도 안 되면 추천안 카드 없이 원래 안내만 */}
      {!recommended && baseAdvice && (
        <Notice tone="warn" detail={adviceParts(baseAdvice)[1]}>{adviceParts(baseAdvice)[0]}</Notice>
      )}
      <fieldset className="min-w-0">
        <legend className="mb-2 text-[14px] font-medium text-gray-700">차량 구성 고르기</legend>
        {same ? (
          <div className="flex flex-col gap-2.5 rounded-xl border border-indigo-700 bg-indigo-50 p-4 ring-1 ring-indigo-700">
            <p className="text-[15px] font-bold text-gray-900">추천과 같아요</p>
            <div className="space-y-1">
              <p className="text-[14px] font-semibold text-gray-800">{specText(recommended, form.cargoTemperature)}</p>
              <p className={`${NOTE} tabular-nums`}>{adviceText(baseAdvice)}</p>
              <CardPrice card={cards.recommended} />
            </div>
            <CardRows card={cards.recommended} />
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {recommended && (
              <OptionCard name={radioName} title="추천안" option={recommended} temperature={form.cargoTemperature} selected={useRecommended} pickLabel="추천안 고르기"
                reason={adviceText(baseAdvice)} card={cards.recommended} diff={priceDiffText(recTotal, mineTotal, '추천안')}
                onSelect={() => onChoose('recommended')} />
            )}
            <OptionCard name={radioName} title="직접 정하기" option={mine} temperature={form.cargoTemperature} selected={!useRecommended} disabled={mineImpossible && !!recommended}
              pickLabel="직접 정한 안 고르기" problem={mineImpossible ? [...mineProblems.values()][0] : null}
              card={cards.mine} diff={priceDiffText(mineTotal, recTotal, '직접 정한 안')} onSelect={() => onChoose('mine')} />
          </div>
        )}
        {/* live 영역은 늘 있고, 바뀐 때만 안내 한 줄 */}
        <div role="status" className="mt-2 empty:hidden">{choiceNote && <Notice>{choiceNote}</Notice>}</div>
      </fieldset>

      <section aria-labelledby={`${radioName}-mine`} className="space-y-4 border-t border-gray-200 pt-4">
        <h3 id={`${radioName}-mine`} className="text-[15px] font-bold text-gray-900">직접 정하기 설정</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="mb-1.5 text-[14px] font-medium text-gray-700">모집 기사 수</p>
            <CountStepper label="모집 기사 수" value={mine.count} min={1} max={100} onChange={onMineCount} unit="명"
              field="vehicleCount" invalid={!!countError} describedBy={countError ? countErrorId : undefined} />
            <FieldError id={countErrorId}>{countError}</FieldError>
            {mine.count > 1 && (
              <p className={`mt-2 ${NOTE}`}>전체 화물을 포장 수량 기준으로 배분한 뒤, 차량별 작업 경유지 · 거리 · 운임을 계산하고 적재 한도를 확인해요.</p>
            )}
          </div>
        </div>
        <div data-field="requiredVehicleType">
          <Segment label="필요 차종" value={form.requiredVehicleType} onChange={onMineType} options={requestVehicleOptions(form.cargoTemperature)}
            labelClassName="text-[14px] font-medium text-gray-700"
            className={`[&>[role=radiogroup]]:grid-flow-row ${form.cargoTemperature === 'CHILLED' || form.cargoTemperature === 'FROZEN' ? '[&>[role=radiogroup]]:grid-cols-3' : '[&>[role=radiogroup]]:grid-cols-2'} sm:[&>[role=radiogroup]]:grid-flow-col sm:[&>[role=radiogroup]]:grid-cols-none`} />
          {['CHILLED', 'FROZEN'].includes(form.cargoTemperature) && <p className={`mt-2 ${NOTE}`}>차종 무관을 골라도 선택한 온도에 맞는 전용 차량 또는 냉장·냉동 조절 가능 차량만 사용할 수 있어요.</p>}
          <FieldError>{typeError}</FieldError>
        </div>
        <div data-field="requiredTonnage">
          <p id={`${radioName}-tonnage`} className={`text-[14px] font-medium ${tonnageError ? 'text-rose-700' : 'text-gray-700'}`}>필요 톤수</p>
          <div role="radiogroup" aria-labelledby={`${radioName}-tonnage`} aria-describedby={tonnageError ? tonnageErrorId : undefined} aria-invalid={tonnageError ? true : undefined}
            className="mt-2 grid grid-cols-5 gap-2 sm:grid-cols-10">
            {TONNAGES.map((t) => {
              const on = form.requiredTonnage === t
              return (
                <button key={t} type="button" role="radio" aria-checked={on} onClick={() => onMineTonnage(t)}
                  className={`h-11 rounded-lg text-[15px] font-semibold tabular-nums ${EASE_COLOR} ${FOCUS} ${on ? 'bg-gray-900 text-white' : 'border border-gray-300 bg-white text-gray-800 hover:bg-gray-50'}`}>
                  {t}톤
                </button>
              )
            })}
          </div>
          {/* 톤수 부족 줄: 늘 보이고, 직접 정한 안을 쓰는 중일 때만 [다음] · 등록을 막음 */}
          <FieldError id={tonnageErrorId}>{tonnageError}</FieldError>
        </div>
      </section>
      <CheckRow checked={sharedLoad} onChange={onSharedLoad}>다른 화물과 함께 운송 허용</CheckRow>
      <div className="space-y-3">
        <QuoteStatus quoteState={quoteState} onReload={onReloadQuote} className="xl:hidden" />
        <VehiclePlanList quote={fee ? quote : null} roundTrip={roundTrip} providedRows={providedRows} />
      </div>
    </>
  )
}

/** 5단계 기사 · 회사 차량: 제공 대수 · 사용 가능 차량 · 다시 조회 · 차량 고르기 (동작은 원래와 같음) */
export function ProvidedStep({ form, vehicleCount, providedCount, maxProvidedCount, onProvidedCount, availability, onRecheck, picker, errors }) {
  const noVehicles = !!form.pickupAt && availability && !availability.error && availability.count === 0
  const recheck = <button type="button" className={officeBtn('outline')} onClick={onRecheck}>사용 가능 차량 다시 조회</button>
  // 사용 가능 차량 한 줄: 일정 전 · 확인 중 · 조회 실패(서버 문구 그대로) · 대수
  const availabilityNotice = !form.pickupAt ? <Notice detail="사용 가능한 차량을 확인한 뒤 제공 대수를 고를 수 있어요."><Key>운송 일정</Key>을 먼저 입력해 주세요.</Notice>
    : !availability ? <Notice icon="clock">조건과 일정에 맞는 사용 가능 차량을 확인하고 있어요.</Notice>
    : availability.error ? <Notice tone="error">{`차량 조회 실패: ${availability.error}`}</Notice>
    : <Notice icon="truck" detail="미승인 · 정비 중 · 예약이 겹치는 차량은 빠져요.">조건 · 일정에 맞는 회사 차량 <Key>{availability.count}대</Key> · 최대 <Key>{maxProvidedCount}대</Key>까지 제공할 수 있어요.</Notice>
  return (
    <>
      {noVehicles && providedCount === 0 ? (
        // 쓸 수 있는 회사 차량이 0대: 주의 판 + 다시 조회, [다음]은 통과 (모두 기사 차량 이용)
        <Notice tone="warn" action={recheck} detail={<>모든 운송(<Key>{vehicleCount}대</Key>)은 기사 차량 이용으로 등록해요.</>}>
          현재 조건과 일정에 맞는 회사 차량이 없어요.
        </Notice>
      ) : (
        <div className="space-y-2">
          <p className="text-[14px] font-medium text-gray-700">회사 제공 차량</p>
          <div className="sm:w-[calc(50%-0.5rem)]">
            <CountStepper label="회사 제공 차량" value={providedCount} min={0} max={maxProvidedCount} onChange={onProvidedCount} unit="대" />
          </div>
          {availabilityNotice}
          {form.pickupAt && recheck}
          {/* 둘째 줄(아래에서 고르기)은 회사 차량을 1대 이상 제공할 때만 */}
          <Notice detail={providedCount > 0 ? '아래에서 제공할 운송 계획과 차량을 골라 주세요.' : null}>
            회사 차량 제공 <Key>{providedCount}대</Key> · 기사 차량 이용 <Key>{vehicleCount - providedCount}대</Key>로 등록해요.
          </Notice>
          {picker}
        </div>
      )}
      <StepError field="provided">{errors?.get('provided')}</StepError>
    </>
  )
}

/** 6단계 확인 · 등록: 이 건 이름 · 결제 방식 · 제외 화물 동의 · 요청 사항 · 1 ~ 5단계 요약 */
export function ConfirmStep({ form, onChange, onPick, errors, summaries, providedRows = [], returnEstimates = [] }) {
  const consentErrorId = useId()
  const consentError = errors?.get('excludedCargoConfirmed')
  return (
    <>
      <Field skin="office" label="이 건 이름 (선택)" hint={<span className="flex justify-between gap-3"><span>기사님에게도 보여요.</span>{' '}<span className="tabular-nums">{form.title.length}/{TITLE_MAX}</span></span>} {...fieldError(errors, 'title')}>
        <Input name="title" data-field="title" maxLength={TITLE_MAX} value={form.title} onChange={onChange} placeholder="예) 월요일 부산 정기 납품" />
      </Field>
      <Field skin="office" label="결제 방식" required {...fieldError(errors, 'paymentMethod')}>
        <select className={`w-full ${SELECT}`} name="paymentMethod" data-field="paymentMethod" value={form.paymentMethod} onChange={onChange} required>
          <option value="">결제 방식 선택</option>
          {PAYMENT_METHODS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
        </select>
      </Field>
      <div>
        <CheckRow checked={form.excludedCargoConfirmed} onChange={(checked) => onPick('excludedCargoConfirmed')(checked)} align="start"
          field="excludedCargoConfirmed" invalid={consentError !== undefined} errorId={consentError ? consentErrorId : undefined}>
          위험물·유해화학물질, 무진동 차량이 필요한 정밀 장비, 해외 운송 화물이 아닙니다.
        </CheckRow>
        <FieldError id={consentErrorId}>{consentError}</FieldError>
      </div>
      <Field skin="office" label="요청 사항" hint={<span className="block text-right tabular-nums">{form.notes.length}/{NOTES_MAX}</span>} {...fieldError(errors, 'notes')}>
        <Textarea name="notes" data-field="notes" maxLength={NOTES_MAX} value={form.notes} onChange={onChange} placeholder="예) 지게차 하차 가능, 도착 30분 전 연락 부탁드립니다." />
      </Field>
      <section aria-label="입력한 내용" className="rounded-xl border border-gray-200 bg-gray-50 p-4">
        <h3 className="text-[15px] font-bold text-gray-900">입력한 내용</h3>
        <dl className="mt-2 divide-y divide-gray-200 text-[14px]">
          {summaries.map((text, i) => (
            <div key={i} className="grid gap-x-4 gap-y-0.5 py-2 last:pb-0 sm:grid-cols-[7.5rem_minmax(0,1fr)]">
              <dt className="font-semibold text-gray-700">{i + 1}. {STEP_TITLES[i]}</dt>
              <dd className="break-words text-gray-900">{text}</dd>
            </div>
          ))}
        </dl>
      </section>
      {providedRows.length > 0 && <section aria-label="차량 인수·반납 조건" className="rounded-xl border border-gray-200 bg-gray-50 p-4">
        <h3 className="text-[15px] font-bold text-gray-900">차량 인수·반납 조건</h3>
        <div className="mt-2 divide-y divide-gray-200">{providedRows.map((row, index) => {
          const settings = resolveReturnSettings(row.returnSettings, form.pickupAddress)
          const due = settings.manualReturnDueAt ? [fullDateTime(settings.manualReturnDueAt), '직접 지정']
            : returnEstimates[index]?.minimumAt ? [fullDateTime(returnEstimates[index].minimumAt), '자동 계산'] : null
          return <div key={index} className="py-3 last:pb-0">
            <p className="text-[14px] font-semibold text-gray-900">{row.vehicleNumber || index + 1}번 운송 계획 · <span className="tabular-nums">{row.plate || '차량 나중 지정'}</span></p>
            <dl className="mt-1 text-[14px]">
              {[
                ['인수', [settings.handoverAddress, settings.handoverDetailAddress].filter(Boolean).join(' · ') || '주소 미입력'],
                ['반납', [settings.returnAddress, settings.returnDetailAddress].filter(Boolean).join(' · ') || '주소 미입력'],
                ['반납 기한', due ? <><span className="tabular-nums">{due[0]}</span> <span className="text-gray-600">· {due[1]}</span></> : '계산 대기'],
              ].map(([label, value]) => (
                <div key={label} className="grid gap-x-4 gap-y-0.5 py-1 sm:grid-cols-[7.5rem_minmax(0,1fr)]">
                  <dt className="font-semibold text-gray-700">{label}</dt>
                  <dd className="break-words text-gray-900">{value}</dd>
                </div>
              ))}
            </dl>
            {row.vehicleProvisionType === 'OPTIONAL' && <p className={`mt-1 ${NOTE_SUB}`}>회사 차량을 선택한 경우에만 적용</p>}
          </div>
        })}</div>
        <p className={`mt-3 border-t border-gray-200 pt-3 ${NOTE_SUB}`}>별도 반납 운행비는 지급되지 않습니다. 회사의 반납 확인 전까지 차량 사용 상태가 유지됩니다.</p>
      </section>}
    </>
  )
}
