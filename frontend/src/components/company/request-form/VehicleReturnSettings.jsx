import { useEffect, useId, useRef, useState } from 'react'
import { FOCUS, Field, Input, Textarea } from '../../common/ui'
import { officeBtn } from '../office'
import { loadPostcode } from '../../../utils/postcode'
import { resolveReturnSettings, returnDeadlineError } from '../../../utils/vehicleReturnSettings'
import { phoneFormat } from '../../../utils/format'
import { Key, Notice } from './formParts'
import { TimeSourceTag } from '../OfficeParts'
import { NOTE, NOTE_SUB } from './formStyles'

/*
 * 운송 계획 한 줄 안의 "차량 인수·반납" (화주 사무용 · 운송 요청 등록 5단계)
 * 단계 판 안이라 테두리 판 없이 위 구분선 + 제목. PC(1024px~)는 왼쪽 장소 · 오른쪽 기한 · 담당자 두 칸
 * 칸 모양은 1단계 경로(RoutePanel)와 같음: 기본 주소(읽기 전용) + [주소 검색] · 상세 주소 · 담당자 이름 / 연락처
 */

const timeText = value => value.replace('T', ' ').slice(0, 16)
const durationText = minutes => `약 ${Math.floor(minutes / 60) ? `${Math.floor(minutes / 60)}시간 ` : ''}${minutes % 60}분`

function ReturnDeadline({ value, estimate, onChange }) {
  const [focused, setFocused] = useState(false)
  const [draft, setDraft] = useState('')
  const automatic = estimate?.returnDueAt?.slice(0, 16) || ''
  const minimum = estimate?.minimumAt?.slice(0, 16) || ''
  const error = returnDeadlineError(value, minimum)
  const mode = value ? '직접 지정' : automatic ? '자동 계산' : '계산 대기'
  return <div>
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
      <Field skin="office" label={<>반납 기한<TimeSourceTag>{mode}</TimeSourceTag></>} error={error} hint="직접 입력한 값을 지우면 자동 계산값으로 돌아가요.">
        <Input type="datetime-local" className="tabular-nums" min={minimum || undefined}
          value={focused ? draft : value || automatic}
          onFocus={() => { setDraft(value || automatic); setFocused(true) }}
          onChange={event => { setDraft(event.target.value); onChange(event.target.value) }}
          onBlur={() => setFocused(false)} />
      </Field>
      <button type="button" className={`${officeBtn('outline', 'lg')} mt-[27px] disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-600 disabled:shadow-none`}
        disabled={!value} onClick={() => { onChange(''); setDraft(''); setFocused(false) }}>
        자동값 복원
      </button>
    </div>
    <Notice icon="clock" tone={estimate?.error && !estimate?.loading ? 'error' : 'plain'} role="status" className="mt-2">
      {estimate?.loading ? '복귀 경로와 최소 반납 시각을 계산하고 있어요.'
        : estimate?.error ? estimate.error
        : minimum ? <>자동 계산된 최소 시각 <Key>{timeText(minimum)}</Key> 이후로 정할 수 있어요.</>
        : '운송 계획과 인수·반납 장소를 선택하면 최소 반납 시각을 계산해요.'}
    </Notice>
  </div>
}

function AddressField({ label, short, value, same, sameLabel, detail, searching, onSearch, onSame, onDetail, detailPlaceholder }) {
  const titleId = useId()
  return <div role="group" aria-labelledby={titleId} className="space-y-3">
    <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-3">
      <h6 id={titleId} className="text-[14px] font-semibold text-gray-900">{label}</h6>
      <label className="flex min-h-10 cursor-pointer items-center gap-2 text-[14px] font-medium text-gray-800">
        <input type="checkbox" checked={same} onChange={event => onSame(event.target.checked)} className={`size-[18px] shrink-0 accent-indigo-700 ${FOCUS}`} />{sameLabel}
      </label>
    </div>
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
      <Field skin="office" label={`${short} 기본 주소`}>
        <Input value={value} readOnly placeholder="주소 검색으로 선택해 주세요" className="read-only:bg-gray-50" />
      </Field>
      <button type="button" aria-label={`${label} 주소 검색`} disabled={searching}
        className={`${officeBtn('outline', 'lg')} mt-[27px]`} onClick={onSearch}>
        주소 검색
      </button>
    </div>
    <Field skin="office" label={`${short} 상세 주소`}>
      <Input value={detail} onChange={event => onDetail(event.target.value)} maxLength={255} placeholder={detailPlaceholder} />
    </Field>
  </div>
}

export default function VehicleReturnSettings({ value, pickupAddress, originAddress, optional, estimate, onChange }) {
  const settings = resolveReturnSettings(value, pickupAddress)
  const headingId = useId()
  const [searching, setSearching] = useState(null)
  const [searchError, setSearchError] = useState('')
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const search = async kind => {
    setSearching(kind)
    setSearchError('')
    try {
      await loadPostcode()
      if (!alive.current) return
      new window.kakao.Postcode({ oncomplete: ({ address, zonecode, sido, sigungu }) => {
        if (!alive.current) return
        onChange({
          [kind + 'Address']: address, [kind + 'Zonecode']: zonecode,
          [kind + 'Sido']: sido, [kind + 'Sigungu']: sigungu,
          [kind === 'handover' ? 'handoverSameAsPickup' : 'returnSameAsHandover']: false,
          ...(settings[kind + 'Address'] !== address ? { [kind + 'DetailAddress']: '' } : {}),
        })
      } }).open()
    } catch {
      if (alive.current) setSearchError('주소 검색을 열지 못했어요. 다시 시도해 주세요.')
    } finally {
      if (alive.current) setSearching(null)
    }
  }
  const distance = estimate?.distanceKm
  const minutes = estimate?.durationSeconds == null ? null : Math.ceil(estimate.durationSeconds / 60)
  return <section aria-labelledby={headingId} className="mt-4 border-t border-gray-200 pt-4">
    <h5 id={headingId} className="text-[14px] font-semibold text-gray-900">차량 인수·반납</h5>
    <p className={`mt-1 ${NOTE}`}>기사에게 제공할 차량의 인수 및 반납 조건을 설정해 주세요.</p>
    {optional && <Notice className="mt-1">기사가 회사 차량을 선택한 경우에만 적용하는 조건이에요.</Notice>}
    <div className="mt-4 grid min-w-0 gap-x-8 gap-y-5 lg:grid-cols-2">
      <div className="min-w-0 space-y-5">
        <AddressField label="인수 장소" short="인수" value={settings.handoverAddress} same={settings.handoverSameAsPickup} sameLabel="상차지와 동일"
          detail={settings.handoverDetailAddress} searching={searching !== null} onSearch={() => search('handover')}
          onSame={checked => onChange({ handoverSameAsPickup: checked })} onDetail={detail => onChange({ handoverDetailAddress: detail })}
          detailPlaceholder="차량 인수 위치, 주차 구역 등" />
        <div className="border-t border-gray-200 pt-4">
          <AddressField label="반납 장소" short="반납" value={settings.returnAddress} same={settings.returnSameAsHandover} sameLabel="인수 장소와 동일"
            detail={settings.returnDetailAddress} searching={searching !== null} onSearch={() => search('return')}
            onSame={checked => onChange({ returnSameAsHandover: checked })} onDetail={detail => onChange({ returnDetailAddress: detail })}
            detailPlaceholder="주차 위치, 반납 구역 등" />
        </div>
        {searchError && <Notice tone="error" role="alert">{searchError}</Notice>}
      </div>
      <div className="min-w-0 space-y-5 border-t border-gray-200 pt-4 lg:border-t-0 lg:pt-0">
        <ReturnDeadline value={settings.manualReturnDueAt} estimate={estimate} onChange={manualReturnDueAt => onChange({ manualReturnDueAt })} />
        <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h6 className="text-[14px] font-semibold text-gray-900">예상 복귀</h6>
            <p className="text-[15px] font-semibold tabular-nums text-gray-900">
              {distance == null ? '거리 계산 대기' : `약 ${Number(distance).toFixed(1)} km`}
              <span aria-hidden="true" className="px-1.5 text-gray-400">·</span>
              {minutes == null ? '시간 계산 대기' : durationText(minutes)}
            </p>
          </div>
          <p className={`mt-0.5 ${NOTE_SUB}`} title={originAddress}>마지막 운송 작업 종료 지점 → 반납 장소 기준</p>
        </div>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <Field skin="office" label="반납 담당자 이름">
            <Input value={settings.contactName} onChange={event => onChange({ contactName: event.target.value })} maxLength={100} placeholder="이름" />
          </Field>
          <Field skin="office" label="반납 담당자 연락처">
            <Input type="tel" inputMode="tel" autoComplete="tel" className="tabular-nums" value={phoneFormat(settings.contactPhone)} onChange={event => onChange({ contactPhone: phoneFormat(event.target.value) })} maxLength={13} placeholder="010-0000-0000" />
          </Field>
        </div>
        <Field skin="office" label="반납 안내" hint={<span className="block text-right tabular-nums">{settings.instructions.length}/200</span>}>
          <Textarea value={settings.instructions} onChange={event => onChange({ instructions: event.target.value })} maxLength={200} placeholder="예) 열쇠 전달 방법, 출입 절차, 기타 반납 시 유의사항" />
        </Field>
      </div>
    </div>
    <Notice className="mt-5" detail="회사에서 반납을 확인할 때까지 차량 사용 상태가 유지돼요.">차량 반납에 대한 별도 운행비는 지급되지 않습니다.</Notice>
  </section>
}
