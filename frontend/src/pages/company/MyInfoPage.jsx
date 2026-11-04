import { useEffect, useState } from 'react'
import { useDispatch } from 'react-redux'
import { getMe, updateMe } from '../../api/userApi'
import { errorMessage } from '../../api/axios'
import { updateUser } from '../../store/userSlice'
import { Alert, Button, Card, Field, InfoRow, Input, Loading, PageTitle } from '../../components/common/ui'
import { fullDate, phoneFormat } from '../../utils/format'

// 고객센터 번호 (실제 번호가 정해지면 여기만 바꾸면 됩니다)
const SUPPORT_PHONE = '02-000-0000'

// 화주(회사 · 개인) 내 정보 — 이메일 · 연락처만 수정, 나머지는 고객센터 문의
export default function MyInfoPage() {
  const [me, setMe] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({ email: '', phone: '' })
  const [saving, setSaving] = useState(false)
  const dispatch = useDispatch()

  useEffect(() => {
    const load = async () => {
      try {
        const res = await getMe()
        setMe(res.data)
      } catch (err) {
        setError(errorMessage(err))
      }
    }
    load()
  }, [])

  // 수정 시작: 지금 값으로 폼 채우기
  const startEdit = () => {
    setForm({ email: me.email ?? '', phone: me.phone ?? '' })
    setError('')
    setNotice('')
    setEditing(true)
  }

  const onChange = (e) => {
    const { name, value } = e.target
    setForm({ ...form, [name]: name === 'phone' ? phoneFormat(value) : value })
  }

  const onSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      const res = await updateMe({ email: form.email.trim(), phone: form.phone })
      setMe(res.data)
      dispatch(updateUser({ email: res.data.email })) // 사이드바 이메일도 바로 바뀌게
      setEditing(false)
      setNotice('내 정보가 수정되었습니다. 다음 로그인부터 바뀐 이메일로 로그인해 주세요.')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  if (!me) return error ? <Alert>{error}</Alert> : <Loading />
  const c = me.company

  return (
    <>
      <PageTitle title="내 정보" right={!editing && <Button onClick={startEdit}>이메일 · 연락처 수정</Button>} />
      <div className="mb-4 space-y-2"><Alert>{error}</Alert><Alert type="success">{notice}</Alert></div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="mb-2 font-bold">{c ? '담당자' : '내 정보'}</h2>
          {editing ? (
            <form onSubmit={onSubmit} className="space-y-4 pt-2">
              <Field label="이메일 (로그인 아이디)" required>
                <Input name="email" type="email" value={form.email} onChange={onChange} required maxLength={255} autoComplete="email" />
              </Field>
              <Field label="연락처">
                <Input name="phone" value={form.phone} onChange={onChange} placeholder="010-1234-5678" inputMode="numeric" />
              </Field>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setEditing(false)} disabled={saving}>취소</Button>
                <Button type="submit" disabled={saving}>{saving ? '저장 중…' : '저장'}</Button>
              </div>
            </form>
          ) : (
            <div className="divide-y divide-slate-100">
              <InfoRow label="이름">{me.name}</InfoRow>
              <InfoRow label="이메일">{me.email}</InfoRow>
              <InfoRow label="연락처">{me.phone}</InfoRow>
              <InfoRow label="가입일">{fullDate(me.createdAt)}</InfoRow>
            </div>
          )}
        </Card>
        <Card>
          <h2 className="mb-2 font-bold">회사</h2>
          {c ? (
            <div className="divide-y divide-slate-100">
              <InfoRow label="회사명">{c.companyName}</InfoRow>
              <InfoRow label="사업자등록번호">{c.businessNumber}</InfoRow>
              <InfoRow label="대표자">{c.representativeName}</InfoRow>
              <InfoRow label="전화번호">{c.phone}</InfoRow>
              <InfoRow label="주소">{c.address}</InfoRow>
            </div>
          ) : <p className="text-sm text-slate-500">개인 화주로 가입해서 소속 회사 정보가 없습니다.</p>}
        </Card>
      </div>

      {/* 이메일 · 연락처 외 변경은 문의 */}
      <p className="mt-6 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600 ring-1 ring-slate-200">
        이름{c ? ' · 회사 정보' : ''} 등 다른 정보 변경은 고객센터{' '}
        <a href={`tel:${SUPPORT_PHONE}`} className="font-semibold text-indigo-700">{SUPPORT_PHONE}</a>로 문의해 주세요.
      </p>
    </>
  )
}
