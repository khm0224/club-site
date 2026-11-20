import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom'
import { Alert, Button, Field, Input, LineIcon, PageHead } from '../../components/common/ui'
import { VEHICLE_TYPES } from '../../utils/format'
import { createCompanyVehicle, updateCompanyVehicle } from '../../api/companyVehicleApi'
import { API_SERVER, errorMessage } from '../../api/axios'

const EMPTY = { plate: '', type: 'CARGO', tonnage: '', status: 'AVAILABLE' }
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
  const [photoData, setPhotoData] = useState(null)
  const [readingPhoto, setReadingPhoto] = useState(false)
  const readerRef = useRef(null)
  useEffect(() => () => readerRef.current?.abort(), [])
  const selectPhoto = event => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!['image/jpeg', 'image/png'].includes(file.type)) return setError('사진은 JPG 또는 PNG 파일로 선택해 주세요.')
    if (file.size > 5 * 1024 * 1024) return setError('사진은 5MB 이하로 선택해 주세요.')
    readerRef.current?.abort()
    const reader = new FileReader()
    readerRef.current = reader
    setReadingPhoto(true)
    setError('')
    reader.onload = () => { setPhotoData(String(reader.result)); setReadingPhoto(false) }
    reader.onerror = () => { setError('사진을 읽을 수 없습니다. 다시 선택해 주세요.'); setReadingPhoto(false) }
    reader.readAsDataURL(file)
  }
  const preview = photoData === null ? original?.imageUrl ? `${API_SERVER}${original.imageUrl}` : null : photoData || null
  const change = (key, value) => setForm(f => ({ ...f, [key]: value }))
  const save = async event => {
    event.preventDefault()
    if (busy || readingPhoto || original?.busy) return
    if (!/^(?:[가-힣]{2})?\d{2,3}[가-힣]\d{4}$/.test(plateKey(form.plate))) return setError('차번 형식을 확인해 주세요. 예: 경기80바1234')
    const body = { plate: form.plate.trim(), type: form.type, tonnage: Number(form.tonnage), status: form.status, photoData }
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
        desc="차량 정보를 입력해 주세요. 담당 기사는 실제 배차에 따라 자동으로 표시돼요." />
      <p className="mb-4 text-sm text-slate-600">등록 정보는 회사 차량 목록에 저장돼요. 신규 차량은 미승인으로 등록되며, 임시로 회사 관리자가 목록의 ‘차량 승인’ 버튼으로 승인할 수 있어요.</p>
      {id && !original ? <Alert>차량 정보를 찾을 수 없어요. 목록으로 돌아가 차량을 다시 선택해 주세요.</Alert> : (
        <section className="max-w-5xl rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
          <h2 className="mb-6 text-lg font-bold">차량 기본 정보</h2>
          <form onSubmit={save}>
            <div className="grid gap-6 sm:grid-cols-2">
              <Field label="차번" required><Input autoFocus required readOnly={!!id} maxLength={20} placeholder="예: 경기80바1234" value={form.plate} onChange={e => change('plate', e.target.value)} /></Field>
              <Field label="차종" required><select aria-label="차종" className={SELECT} value={form.type} onChange={e => change('type', e.target.value)}>{VEHICLE_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}</select></Field>
              <Field label="최대 적재량 (t)" required><Input required type="number" min="0.01" max="99.99" step="0.01" placeholder="예: 2.5" value={form.tonnage} onChange={e => change('tonnage', e.target.value)} /></Field>
              <Field label="차량 상태" required><select aria-label="차량 상태" className={SELECT} value={form.status} onChange={e => change('status', e.target.value)}>{Object.entries(STATES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
            </div>
            <section aria-labelledby="vehicle-photo-title" className="mt-8 border-t border-slate-100 pt-6">
              <h2 id="vehicle-photo-title" className="text-lg font-bold">차량 사진 <span className="text-sm font-normal text-slate-500">선택</span></h2>
              <p className="mt-2 text-sm text-slate-500">JPG·PNG 사진 1장, 최대 5MB. 사진 없이도 차량을 등록할 수 있어요.</p>
              {preview && <img src={preview} alt="등록할 차량 사진 미리보기" className="mt-4 max-h-64 w-full max-w-md rounded-lg border border-slate-200 object-contain" />}
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <input aria-label="차량 사진 선택" type="file" accept="image/jpeg,image/png" disabled={busy || original?.busy} onChange={selectPhoto} className="max-w-full text-sm file:mr-3 file:rounded-lg file:border file:border-slate-300 file:bg-white file:px-4 file:py-2 file:font-semibold" />
                {readingPhoto && <span role="status" className="text-sm text-slate-500">사진 읽는 중…</span>}
                {preview && <Button type="button" variant="outline" disabled={busy || original?.busy} onClick={() => { readerRef.current?.abort(); setReadingPhoto(false); setPhotoData('') }}>사진 삭제</Button>}
              </div>
            </section>
            <section aria-labelledby="vehicle-documents-title" className="mt-8 border-t border-slate-100 pt-6">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="vehicle-documents-title" className="text-lg font-bold">증빙서류</h2>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-500">준비 중</span>
              </div>
              <p className="mt-2 text-sm leading-6 text-slate-600">차량 확인에 필요한 서류를 첨부하는 공간이에요. 현재는 안내용이며 파일 첨부·저장·심사는 지원하지 않아요.</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                {[
                  ['자동차등록증', '차량 명의·차번·제원 확인'],
                  ['보험가입증명서', '차량 보험 가입 정보 확인'],
                  ['자동차검사 증명서', '차량 검사 정보 확인'],
                ].map(([title, description]) => (
                  <div key={title} className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4">
                    <p className="font-semibold text-slate-800">{title}</p>
                    <p className="mt-1 text-xs leading-5 text-slate-500">{description}</p>
                    <Button type="button" variant="outline" className="mt-3" disabled>＋ 서류 첨부</Button>
                  </div>
                ))}
              </div>
            </section>
            <div className="mt-5" aria-live="polite"><Alert>{error}</Alert></div>
            {original?.busy && <Alert>배차 진행 중인 차량은 정보를 수정할 수 없어요.</Alert>}
            <div className="mt-8 flex justify-end gap-3 border-t border-slate-100 pt-6"><Button type="button" variant="outline" onClick={() => navigate('/company/vehicles')}>취소</Button><Button type="submit" busy={busy} disabled={readingPhoto || original?.busy}>{id ? '수정 완료' : '차량 등록'}</Button></div>
          </form>
        </section>
      )}
    </>
  )
}
