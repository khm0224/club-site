import { useState } from 'react'
import { Field, Input } from '../../common/ui'
import { TimeSourceTag } from '../OfficeParts'

export default function ScheduleTimeField({ name, label, value, automatic, minimum, onChange, loading, error }) {
  const [focused, setFocused] = useState(false)
  const [draft, setDraft] = useState('')
  const min = minimum?.slice(0, 16) || ''
  const early = value && min && Date.parse(value) < Date.parse(min)
  const message = early ? `${min.replace('T', ' ')} 이전으로 지정할 수 없어요.` : error
  const displayed = focused ? draft : value || automatic?.slice(0, 16) || ''
  return <Field skin="office" label={<>{label}<TimeSourceTag>{value ? '직접 지정' : '자동 계산'}</TimeSourceTag></>}
    error={message} hint={loading ? '예상 시간을 계산하고 있어요.' : min ? `최소 ${min.replace('T', ' ')} · 값을 지우고 입력란을 벗어나면 자동 계산값으로 돌아가요.` : '상차 시각과 경로를 선택하면 주행시간 + 여유 1시간으로 자동 계산해요.'}>
    <Input name={name} data-field={name} type="datetime-local" className="tabular-nums" min={min || undefined} value={displayed}
      onFocus={() => { setDraft(value || automatic?.slice(0, 16) || ''); setFocused(true) }}
      onChange={event => { setDraft(event.target.value); onChange(event) }} onBlur={() => setFocused(false)} />
  </Field>
}
