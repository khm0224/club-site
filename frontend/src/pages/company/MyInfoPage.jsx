import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useDispatch } from 'react-redux'
import { getMe, updateMe } from '../../api/userApi'
import { getMyVerification } from '../../api/verificationApi'
import { errorMessage } from '../../api/axios'
import { updateUser } from '../../store/userSlice'
import { Alert, Button, FOCUS, Field, Input, Loading, VerifyBadge } from '../../components/common/ui'
import { bizFormat, dateTime, fullDate, phoneFormat } from '../../utils/format'

// 고객센터 번호 (실제 번호가 정해지면 여기만 바꾸면 됩니다)
const SUPPORT_PHONE = '02-000-0000'

/*
 * 화주(회사 · 개인) 내 정보 — 설정 화면 모양
 * 맨 위 프로필 띠(이니셜 · 이름 · 회사 · 가입일) → 아래 섹션 2개
 * 섹션 = 왼쪽 제목·설명 / 오른쪽 항목 (라벨과 값을 한 줄에 붙여 읽기 쉽게, 값은 왼쪽 정렬)
 * 고칠 수 있는 건 이메일 · 연락처뿐 → 담당자 섹션에만 "수정" 버튼, 회사 섹션은 자물쇠 + 문의 안내
 * 데이터: getMe() / updateMe({ email, phone }) 그대로
 */
export default function MyInfoPage() {
  const [me, setMe] = useState(null)
  const [verification, setVerification] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({ email: '', phone: '' })
  const [saving, setSaving] = useState(false)
  const dispatch = useDispatch()

  useEffect(() => {
    const load = async () => {
      try {
        const [res, verifyRes] = await Promise.all([getMe(), getMyVerification()])
        setMe(res.data)
        setVerification(verifyRes.data)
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
  const approved = me.verificationStatus === 'APPROVED'

  return (
    <div className="max-w-[1080px]">
      {/* 머리: 요청 목록과 같은 꼴 */}
      <div className="mb-6 flex items-center gap-4">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-slate-900 text-white" aria-hidden="true">
          <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0" /></svg>
        </span>
        <div>
          <p className="text-[13px] font-semibold text-slate-500">계정</p>
          <h1 className="mt-0.5 text-[26px] font-bold leading-tight tracking-[-0.02em] text-slate-900">내 정보</h1>
          <p className="mt-1 hidden text-[15px] text-slate-600 sm:block">이메일과 연락처는 여기서 바로 바꿀 수 있어요.</p>
        </div>
      </div>

      <div className="mb-4 space-y-2" aria-live="polite"><Alert>{error}</Alert><Alert type="success">{notice}</Alert></div>

      {/* 프로필 띠 */}
      <section className="mb-5 flex flex-wrap items-center gap-5 rounded-lg border border-slate-200 bg-white px-6 py-5">
        <span className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-indigo-100 text-[26px] font-bold text-indigo-700" aria-hidden="true">
          {(me.name ?? '?').slice(0, 1)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[22px] font-bold text-slate-900">{me.name}</p>
          <p className="mt-0.5 truncate text-[15px] text-slate-600">{me.email}</p>
        </div>
        <p className="w-full text-[14px] text-slate-500 sm:w-auto sm:text-right">
          <b className="font-semibold text-slate-800">{c ? c.companyName : '개인 화주'}</b>
          <span className="mx-2 text-slate-300" aria-hidden="true">|</span>
          가입 <span className="tabular-nums">{fullDate(me.createdAt)}</span>
        </p>
      </section>

      {/* 담당자 */}
      <Section
        title={c ? '담당자 정보' : '내 정보'}
        desc="로그인 아이디(이메일)와 연락받을 번호예요."
        action={!editing && <Button variant="outline" onClick={startEdit}>수정</Button>}
      >
        {editing ? (
          <form onSubmit={onSubmit} className="space-y-4 px-6 py-5">
            <Field label="이메일 (로그인 아이디)" required>
              <Input name="email" type="email" value={form.email} onChange={onChange} required maxLength={255} autoComplete="email" />
            </Field>
            <Field label="연락처">
              <Input name="phone" value={form.phone} onChange={onChange} placeholder="010-1234-5678" inputMode="numeric" />
            </Field>
            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" onClick={() => setEditing(false)} disabled={saving}>취소</Button>
              <Button type="submit" disabled={saving}>{saving ? '저장 중…' : '저장'}</Button>
            </div>
          </form>
        ) : (
          <dl>
            <Row label="이름">{me.name}</Row>
            <Row label="이메일">{me.email}</Row>
            <Row label="연락처">{me.phone}</Row>
          </dl>
        )}
      </Section>

      {/* 회사 */}
      <Section
        title="회사 정보"
        desc={c ? '사업자 정보는 고객센터를 통해서만 바꿀 수 있어요.' : '개인 화주로 가입했어요.'}
        action={
          <span className="inline-flex items-center gap-1.5 text-[14px] text-slate-500">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3" /></svg>
            수정 불가
          </span>
        }
      >
        {c ? (
          <dl>
            <Row label="회사명">{c.companyName}</Row>
            <Row label="사업자등록번호"><span className="tabular-nums">{bizFormat(c.businessNumber)}</span></Row>
            <Row label="대표자">{c.representativeName}</Row>
            <Row label="전화번호"><span className="tabular-nums">{c.phone}</span></Row>
            <Row label="주소">{c.address}</Row>
          </dl>
        ) : <p className="px-6 py-5 text-[15px] text-slate-600">소속 회사 정보가 없어요.</p>}
      </Section>

      {/* 인증: 본인인증 · 사업자 인증 상태 (GET /api/verifications/me) */}
      <Section
        title="인증"
        desc={approved ? '인증을 마쳐서 운송 요청을 등록할 수 있어요.' : '인증을 마쳐야 운송 요청을 등록할 수 있어요.'}
        action={
          <Link to="/company/verify" className={`inline-flex h-10 items-center rounded-lg px-4 text-[14px] font-semibold ${approved ? 'text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50' : 'bg-indigo-700 text-white hover:bg-indigo-800'} ${FOCUS}`}>
            {approved ? '인증 정보' : '인증하기'}
          </Link>
        }
      >
        <dl>
          <Row label="상태"><VerifyBadge status={me.verificationStatus} /></Row>
          <Row label="본인인증">{me.phoneVerified ? '완료' : '미완료'}</Row>
          {c && <Row label="사업자 인증">{approved ? '완료' : '미완료'}</Row>}
          {approved && <Row label="인증 시각"><span className="tabular-nums">{dateTime(verification?.verifiedAt)}</span></Row>}
          {verification?.verificationStatus === 'REJECTED' && <Row label="거절 사유">{verification.rejectionReason}</Row>}
        </dl>
      </Section>

      {/* 문의 */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-900 px-6 py-5 text-white">
        <div>
          <p className="text-[16px] font-semibold">{c ? '이름이나 회사 정보를' : '이름을'} 바꿔야 하나요?</p>
          <p className="mt-0.5 text-[14px] text-slate-300">고객센터로 연락 주시면 확인 후 바꿔 드려요.</p>
        </div>
        <a href={`tel:${SUPPORT_PHONE}`} className="inline-flex h-11 items-center gap-2 rounded-lg bg-white px-5 text-[15px] font-semibold text-slate-900 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2" /></svg>
          {SUPPORT_PHONE}
        </a>
      </div>
    </div>
  )
}

/** 설정 섹션: PC는 왼쪽 제목·설명 / 오른쪽 내용, 휴대폰은 위아래 */
function Section({ title, desc, action, children }) {
  return (
    <section className="mb-5 overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4">
        <div>
          <h2 className="text-[17px] font-bold text-slate-900">{title}</h2>
          <p className="mt-0.5 text-[14px] text-slate-500">{desc}</p>
        </div>
        <div className="shrink-0">{action}</div>
      </div>
      {children}
    </section>
  )
}

/** 항목 한 줄: 라벨 고정 폭 + 값 (둘 다 왼쪽 정렬이라 눈이 멀리 안 감) */
function Row({ label, children }) {
  return (
    <div className="grid gap-1 border-b border-slate-100 px-6 py-4 last:border-b-0 sm:grid-cols-[180px_minmax(0,1fr)] sm:items-center sm:gap-4">
      <dt className="text-[15px] text-slate-500">{label}</dt>
      <dd className="break-words text-[16px] font-medium text-slate-900">{children ?? '-'}</dd>
    </div>
  )
}
