import { useEffect, useId, useRef, useState } from 'react'
import { Field, FOCUS, Input, VehicleIcon } from '../../common/ui'
import { Icon } from '../../common/consoleIcons'
import { officeBtn } from '../office'
import { loadPostcode } from '../../../utils/postcode'
import { resolveReturnSettings, returnDeadlineError } from '../../../utils/vehicleReturnSettings'
import { phoneFormat } from '../../../utils/format'
import './VehicleReturnSettings.css'

const HINT = 'text-[14px] leading-5 text-gray-600'
const INPUT = 'vehicle-return-input min-w-0 bg-white text-[14px]'

function ReturnDeadline({ value, estimate, onChange }) {
  const [focused, setFocused] = useState(false)
  const [draft, setDraft] = useState('')
  const automatic = estimate?.returnDueAt?.slice(0, 16) || ''
  const minimum = estimate?.minimumAt?.slice(0, 16) || ''
  const error = returnDeadlineError(value, minimum)
  const mode = value ? '직접 지정' : automatic ? '자동 계산' : '계산 대기'
  return <div className="vehicle-return-deadline">
    <div className="grid min-w-0 items-start gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
      <Field skin="office" label={<>반납 기한 <span className="ml-2 rounded bg-indigo-50 px-2 py-0.5 text-[12px] font-medium text-indigo-700">{mode}</span></>} error={error}>
        <Input type="datetime-local" className={INPUT} min={minimum || undefined}
          value={focused ? draft : value || automatic}
          onFocus={() => { setDraft(value || automatic); setFocused(true) }}
          onChange={event => { setDraft(event.target.value); onChange(event.target.value) }}
          onBlur={() => setFocused(false)} />
      </Field>
      <button type="button" className={`${officeBtn('outline')} sm:mt-[27px] disabled:cursor-not-allowed disabled:opacity-50`}
        disabled={!value} onClick={() => { onChange(''); setDraft(''); setFocused(false) }}>
        <span aria-hidden="true">↺</span> 자동값 복원
      </button>
    </div>
    <p className={`mt-2 ${HINT}`}>직접 입력한 값을 지우면 자동 계산값으로 복원돼요.</p>
    <p className="mt-2 rounded-lg bg-indigo-50 px-3 py-1.5 text-[14px] leading-5 text-indigo-700" role="status">
      {estimate?.loading ? '복귀 경로와 최소 반납 시각을 계산하고 있어요.'
        : estimate?.error ? estimate.error
        : minimum ? `자동 계산된 최소 시각: ${minimum.replace('T', ' ')} 이후 선택 가능`
        : '운송 계획과 인수·반납 장소를 선택하면 최소 반납 시각을 계산해요.'}
    </p>
  </div>
}

function AddressField({ label, value, same, sameLabel, detail, searching, onSearch, onSame, onDetail, detailPlaceholder }) {
  const id = useId()
  const detailId = useId()
  return <div className="min-w-0">
    <label htmlFor={id} className="mb-2 block text-[14px] font-semibold text-gray-900">{label}</label>
    <div className="vehicle-return-address-input flex min-w-0 items-center rounded-lg border border-slate-300 bg-white focus-within:ring-2 focus-within:ring-indigo-600">
      <Icon name="map" size={18} className="ml-3 shrink-0 text-indigo-600" />
      <input id={id} value={value} readOnly placeholder="주소 검색으로 선택해 주세요"
        className="h-10 min-w-0 flex-1 bg-transparent px-2 text-[14px] text-gray-900 outline-none" />
      <button type="button" aria-label={`${label} 주소 검색`} disabled={searching}
        className={`grid size-10 shrink-0 place-items-center rounded-md text-gray-700 hover:bg-indigo-50 disabled:opacity-50 ${FOCUS}`} onClick={onSearch}>
        <Icon name="search" size={19} />
      </button>
    </div>
    <label className="mt-1 flex min-h-8 cursor-pointer items-center justify-end gap-2 text-[14px] font-medium text-gray-800">
      <input type="checkbox" checked={same} onChange={event => onSame(event.target.checked)} className={`size-4 accent-indigo-700 ${FOCUS}`} />{sameLabel}
    </label>
    <div className="vehicle-return-inline mt-2">
      <label htmlFor={detailId} className="text-[14px] font-semibold text-gray-900">{label === '인수 장소' ? '인수' : '반납'} 상세 주소</label>
      <Input id={detailId} className={INPUT} value={detail} onChange={event => onDetail(event.target.value)} maxLength={255} placeholder={detailPlaceholder} />
    </div>
  </div>
}

export default function VehicleReturnSettings({ value, pickupAddress, originAddress, optional, estimate, onChange }) {
  const settings = resolveReturnSettings(value, pickupAddress)
  const headingId = useId()
  const contactId = useId()
  const phoneId = useId()
  const instructionsId = useId()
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
  return <section aria-labelledby={headingId} className="vehicle-return-settings mt-5 rounded-2xl border border-indigo-100 bg-gradient-to-br from-white to-indigo-50/50 p-4 sm:p-5">
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <VehicleIcon className="size-6 shrink-0 text-indigo-600" />
      <h5 id={headingId} className="text-[16px] font-bold text-gray-900">차량 인수·반납 설정</h5>
      <p className="text-[14px] leading-5 text-gray-600">기사에게 제공할 차량의 인수 및 반납 조건을 설정해 주세요.</p>
    </div>
    {optional && <p className="mt-2 text-[14px] leading-5 text-indigo-700">기사가 회사 차량을 선택한 경우에만 적용하는 조건이에요.</p>}
    <div className="vehicle-return-columns mt-5 grid min-w-0 gap-6">
      <div className="vehicle-return-addresses min-w-0 space-y-5">
        <AddressField label="인수 장소" value={settings.handoverAddress} same={settings.handoverSameAsPickup} sameLabel="상차지와 동일"
          detail={settings.handoverDetailAddress} searching={searching !== null} onSearch={() => search('handover')}
          onSame={checked => onChange({ handoverSameAsPickup: checked })} onDetail={detail => onChange({ handoverDetailAddress: detail })}
          detailPlaceholder="차량 인수 위치, 주차 구역 등" />
        <div className="border-t border-indigo-100 pt-5">
          <AddressField label="반납 장소" value={settings.returnAddress} same={settings.returnSameAsHandover} sameLabel="인수 장소와 동일"
            detail={settings.returnDetailAddress} searching={searching !== null} onSearch={() => search('return')}
            onSame={checked => onChange({ returnSameAsHandover: checked })} onDetail={detail => onChange({ returnDetailAddress: detail })}
            detailPlaceholder="주차 위치, 반납 구역 등" />
        </div>
        {searchError && <p role="alert" className="text-[14px] text-rose-700">{searchError}</p>}
      </div>
      <div className="min-w-0 space-y-4">
        <ReturnDeadline value={settings.manualReturnDueAt} estimate={estimate} onChange={manualReturnDueAt => onChange({ manualReturnDueAt })} />
        <div className="vehicle-return-route rounded-xl bg-indigo-50 px-3 py-3">
          <div className="min-w-0">
            <h6 className="text-[14px] font-bold text-gray-900">예상 복귀 정보</h6>
            <p className="mt-1 text-[13px] leading-5 text-gray-600" title={originAddress}>마지막 운송 작업 종료 지점 → 반납 장소 기준</p>
          </div>
          <div className="vehicle-return-route-stats grid grid-cols-2 divide-x divide-indigo-200 text-[14px] font-bold text-gray-900">
            <p className="pr-3">{distance == null ? '거리 계산 대기' : `약 ${Number(distance).toFixed(1)} km`}</p>
            <p className="pl-3">{minutes == null ? '시간 계산 대기' : `약 ${Math.floor(minutes / 60) ? `${Math.floor(minutes / 60)}시간 ` : ''}${minutes % 60}분`}</p>
          </div>
        </div>
        <div className="vehicle-return-inline">
          <label htmlFor={contactId} className="text-[14px] font-semibold text-gray-900">반납 담당자</label>
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            <div className="vehicle-return-icon-input">
              <Icon name="user" size={16} className="text-indigo-600" />
              <Input id={contactId} className={INPUT} value={settings.contactName} onChange={event => onChange({ contactName: event.target.value })} maxLength={100} placeholder="담당자 이름" />
            </div>
            <div className="vehicle-return-icon-input">
              <label htmlFor={phoneId} className="sr-only">반납 담당자 연락처</label>
              <Icon name="phone" size={16} className="text-indigo-600" />
              <Input id={phoneId} type="tel" inputMode="tel" autoComplete="tel" className={INPUT} value={phoneFormat(settings.contactPhone)} onChange={event => onChange({ contactPhone: phoneFormat(event.target.value) })} maxLength={13} placeholder="010-0000-0000" />
            </div>
          </div>
        </div>
        <div className="vehicle-return-inline items-start!">
          <label htmlFor={instructionsId} className="pt-2 text-[14px] font-semibold text-gray-900">반납 안내</label>
          <div className="vehicle-return-notes">
            <textarea id={instructionsId} value={settings.instructions} onChange={event => onChange({ instructions: event.target.value })} maxLength={200} placeholder="열쇠 전달 방법, 출입 절차, 기타 반납 시 유의사항" aria-describedby={`${instructionsId}-count`} />
            <span id={`${instructionsId}-count`} className="pointer-events-none absolute right-3 bottom-2 text-[12px] tabular-nums text-gray-600">{settings.instructions.length} / 200</span>
          </div>
        </div>
      </div>
    </div>
    <div className="mt-5 space-y-1 border-t border-indigo-100 pt-4">
      <p className="flex items-start gap-2 text-[14px] font-medium leading-6 text-gray-800"><Icon name="info" size={18} className="mt-0.5 shrink-0" />차량 반납에 대한 별도 운행비는 지급되지 않습니다.</p>
      <p className="pl-6 text-[13px] leading-5 text-gray-600">회사에서 반납을 확인할 때까지 차량 사용 상태가 유지돼요.</p>
    </div>
  </section>
}
