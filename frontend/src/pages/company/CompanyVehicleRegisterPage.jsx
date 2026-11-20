import { useEffect, useState } from 'react'
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom'
import { Alert, Button, Field, Input, LineIcon, PageHead } from '../../components/common/ui'
import { VEHICLE_TYPES } from '../../utils/format'
import { createCompanyVehicle, updateCompanyVehicle, getCompanyVehicleDrivers } from '../../api/companyVehicleApi'
import { errorMessage } from '../../api/axios'

const EMPTY = { plate: '', type: 'CARGO', tonnage: '', status: 'AVAILABLE', driverMemberId: '' }
const STATES = { AVAILABLE: '운행 가능', MAINTENANCE: '정비 중', INACTIVE: '운행 중지' }
const SELECT = 'h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:outline-indigo-600'
const plateKey = value => value.replace(/\s/g, '')

export default function CompanyVehicleRegisterPage() {
  const { vehicles, reflectVehicle } = useOutletContext()
  const { id } = useParams()
  const navigate = useNavigate()
  const original = id ? vehicles.find(v => String(v.id) === id) : null
  const [form, setForm] = useState(() => ({ ...(original ?? EMPTY) }))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [drivers, setDrivers] = useState([])
  const [driverError, setDriverError] = useState('')
  useEffect(() => {
    let alive = true
    getCompanyVehicleDrivers().then(r => { if (alive) setDrivers(r.data) })
      .catch(e => { if (alive) setDriverError(errorMessage(e)) })
    return () => { alive = false }
  }, [])
  const change = (key, value) => setForm(f => ({ ...f, [key]: value }))
  const save = async event => {
    event.preventDefault()
    if (busy || original?.busy) return
    if (!/^(?:[가-힣]{2})?\d{2,3}[가-힣]\d{4}$/.test(plateKey(form.plate))) return setError('차번 형식을 확인해 주세요. 예: 경기80바1234')
    const body = { plate: form.plate.trim(), type: form.type, tonnage: Number(form.tonnage), status: form.status,
      driverMemberId: form.driverMemberId ? Number(form.driverMemberId) : null }
    setBusy(true); setError('')
    try {
      const response = id ? await updateCompanyVehicle(id, body) : await createCompanyVehicle(body)
      reflectVehicle(response.data)
      navigate('/company/vehicles', { replace: true })
    } catch (e) { setError(errorMessage(e)) } finally { setBusy(false) }
  }
  return (
    <>
      <Link to="/company/vehicles" className="mb-5 inline-block rounded text-sm font-semibold text-slate-600 hover:text-indigo-700 focus-visible:outline-2 focus-visible:outline-indigo-600">‹ 회사 차량 목록</Link>
      <PageHead group="회사" title={id ? '차량 상세 수정' : '차량 상세 등록'}
        icon={<LineIcon d="M3 6h12v11H3zM15 10h4l3 4v3h-7M7 17a2 2 0 110 4 2 2 0 010-4M18 17a2 2 0 110 4 2 2 0 010-4" />}
        desc="차량 정보와 담당 기사를 직접 입력해 주세요." />
      <p className="mb-4 text-sm text-slate-600">등록 정보는 회사 차량 목록에 저장돼요. 신규 차량은 검증 전까지 미승인 상태이며 배차에 사용할 수 없어요.</p>
      <Alert>{driverError}</Alert>
      {id && !original ? <Alert>차량 정보를 찾을 수 없어요. 목록으로 돌아가 차량을 다시 선택해 주세요.</Alert> : (
        <section className="max-w-5xl rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
          <h2 className="mb-6 text-lg font-bold">차량 기본 정보</h2>
          <form onSubmit={save}>
            <div className="grid gap-6 sm:grid-cols-2">
              <Field label="차번" required><Input autoFocus required readOnly={!!id} maxLength={20} placeholder="예: 경기80바1234" value={form.plate} onChange={e => change('plate', e.target.value)} /></Field>
              <Field label="차종" required><select aria-label="차종" className={SELECT} value={form.type} onChange={e => change('type', e.target.value)}>{VEHICLE_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}</select></Field>
              <Field label="최대 적재량 (t)" required><Input required type="number" min="0.01" max="99.99" step="0.01" placeholder="예: 2.5" value={form.tonnage} onChange={e => change('tonnage', e.target.value)} /></Field>
              <Field label="차량 상태" required><select aria-label="차량 상태" className={SELECT} value={form.status} onChange={e => change('status', e.target.value)}>{Object.entries(STATES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
              <Field label="담당 기사"><select aria-label="담당 기사" className={SELECT} value={form.driverMemberId ?? ''} onChange={e => change('driverMemberId', e.target.value)}><option value="">미배정</option>{drivers.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
            </div>
            <div className="mt-5" aria-live="polite"><Alert>{error}</Alert></div>
            {original?.busy && <Alert>배차 진행 중인 차량은 정보를 수정할 수 없어요.</Alert>}
            <div className="mt-8 flex justify-end gap-3 border-t border-slate-100 pt-6"><Button type="button" variant="outline" onClick={() => navigate('/company/vehicles')}>취소</Button><Button type="submit" busy={busy} disabled={original?.busy || !!driverError}>{id ? '수정 완료' : '차량 등록'}</Button></div>
          </form>
        </section>
      )}
    </>
  )
}
