import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useDispatch } from 'react-redux'
import { getMe, updateMe } from '../../api/userApi'
import { getMyVerification } from '../../api/verificationApi'
import { errorMessage } from '../../api/axios'
import { updateUser } from '../../store/userSlice'
import { Alert, Button, FOCUS, Field, Input, LineIcon, Loading, PageHead, Tabs, VerifyBadge } from '../../components/common/ui'
import { bizFormat, dateTime, fullDate, phoneFormat } from '../../utils/format'

// 고객센터 번호 (실제 번호가 정해지면 여기만 바꾸면 됩니다)
const SUPPORT_PHONE = '02-000-0000'

/*
 * 화주(회사 · 개인) 내 정보 — 한 화면에 다 늘어놓지 않게
 * 맨 위 프로필 띠(이니셜 · 이름 · 회사 · 가입일 · 인증 배지) → 탭 [담당자 | 회사 | 인증] (개인 화주는 회사 탭 없음)
 * 탭은 주소 ?tab=company · verify 로 기억 (새로고침 · 뒤로가기 유지)
 * 고칠 수 있는 건 이메일 · 연락처뿐 → 담당자 탭에만 "수정", 회사 탭은 자물쇠 + 고객센터 한 줄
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
  const [params, setParams] = useSearchParams()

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

  const TABS = [
    { value: 'me', label: c ? '담당자' : '내 정보' },
    ...(c ? [{ value: 'company', label: '회사' }] : []),
    { value: 'verify', label: '인증' },
  ]
  const tab = TABS.some((t) => t.value === params.get('tab')) ? params.get('tab') : 'me'
  const lock = (
    <span className="inline-flex items-center gap-1.5 text-[14px] text-slate-500">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3" /></svg>
      수정 불가
    </span>
  )

  return (
    <div className="max-w-[1080px]">
      <PageHead icon={<LineIcon d="M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0" />} group="계정" title="내 정보" desc="이메일과 연락처는 담당자 탭에서 바로 바꿀 수 있어요." />

      <div className="mb-4 space-y-2" aria-live="polite"><Alert>{error}</Alert><Alert type="success">{notice}</Alert></div>

      {/* 프로필 띠 */}
      <section className="mb-5 flex flex-wrap items-center gap-5 rounded-lg border border-slate-200 bg-white px-6 py-5">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-slate-100 text-[22px] font-bold text-slate-700" aria-hidden="true">
          {(me.name ?? '?').slice(0, 1)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2.5 text-[20px] font-bold text-slate-900">{me.name}<VerifyBadge status={me.verificationStatus} /></p>
          <p className="mt-0.5 truncate text-[15px] text-slate-600">{me.email}</p>
        </div>
        <p className="w-full text-[14px] text-slate-500 sm:w-auto sm:text-right">
          <b className="font-semibold text-slate-800">{c ? c.companyName : '개인 화주'}</b>
          <span className="mx-2 text-slate-300" aria-hidden="true">|</span>
          가입 <span className="tabular-nums">{fullDate(me.createdAt)}</span>
        </p>
      </section>

      {/* 탭 판 */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <Tabs inCard label="내 정보" items={TABS} value={tab} onChange={(v) => { setEditing(false); setParams(v === 'me' ? {} : { tab: v }, { replace: true }) }} />

        {tab === 'me' && (
          <div role="tabpanel" aria-label="담당자 정보">
            <PanelHead desc="로그인 아이디(이메일)와 연락받을 번호예요." action={!editing && <Button variant="outline" onClick={startEdit}>수정</Button>} />
            {editing ? (
              <form onSubmit={onSubmit} className="max-w-[560px] space-y-4 px-6 py-5">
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
                <Row label="연락처"><Num>{me.phone}</Num></Row>
              </dl>
            )}
          </div>
        )}

        {tab === 'company' && c && (
          <div role="tabpanel" aria-label="회사 정보">
            <PanelHead desc="사업자 정보는 고객센터를 통해서만 바꿀 수 있어요." action={lock} />
            <dl>
              <Row label="회사명">{c.companyName}</Row>
              <Row label="사업자등록번호"><Num>{bizFormat(c.businessNumber)}</Num></Row>
              <Row label="대표자">{c.representativeName}</Row>
              <Row label="전화번호"><Num>{c.phone}</Num></Row>
              <Row label="주소">{c.address}</Row>
            </dl>
            <p className="flex flex-wrap items-center gap-x-2 border-t border-slate-100 px-6 py-4 text-[14px] text-slate-500">
              회사 정보를 바꿔야 하면 고객센터로 연락해 주세요.
              <a href={`tel:${SUPPORT_PHONE}`} className={`rounded font-semibold tabular-nums text-slate-800 underline underline-offset-4 hover:text-slate-950 ${FOCUS}`}>{SUPPORT_PHONE}</a>
            </p>
          </div>
        )}

        {tab === 'verify' && (
          <div role="tabpanel" aria-label="인증">
            <PanelHead
              desc={approved ? '인증을 마쳐서 운송 요청을 등록할 수 있어요.' : '인증을 마쳐야 운송 요청을 등록할 수 있어요.'}
              action={
                <Link to="/company/verify" className={`inline-flex h-10 items-center rounded-lg px-4 text-[14px] font-semibold ${approved ? 'text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50' : 'bg-indigo-700 text-white hover:bg-indigo-800'} ${FOCUS}`}>
                  {approved ? '인증 정보' : '인증하기'}
                </Link>
              }
            />
            <dl>
              <Row label="상태"><VerifyBadge status={me.verificationStatus} /></Row>
              <Row label="본인인증">{me.phoneVerified ? '완료' : '미완료'}</Row>
              {c && <Row label="사업자 인증">{approved ? '완료' : '미완료'}</Row>}
              {approved && <Row label="인증 시각"><Num>{dateTime(verification?.verifiedAt)}</Num></Row>}
              {verification?.verificationStatus === 'REJECTED' && <Row label="거절 사유">{verification.rejectionReason}</Row>}
            </dl>
          </div>
        )}
      </section>

      {!c && (
        <p className="mt-4 text-[14px] text-slate-500">
          이름을 바꿔야 하면 고객센터로 연락해 주세요. <a href={`tel:${SUPPORT_PHONE}`} className={`rounded font-semibold tabular-nums text-slate-800 underline underline-offset-4 ${FOCUS}`}>{SUPPORT_PHONE}</a>
        </p>
      )}
    </div>
  )
}

/** 탭 안 머리줄: 설명 한 줄 + 오른쪽 버튼 */
function PanelHead({ desc, action }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-3.5">
      <p className="text-[14px] text-slate-500">{desc}</p>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}

/** 숫자 값 (비어 있으면 "-") */
function Num({ children }) {
  return <span className="tabular-nums">{children || '-'}</span>
}

/** 항목 한 줄: 라벨 고정 폭 + 값 (둘 다 왼쪽 정렬이라 눈이 멀리 안 감) */
function Row({ label, children }) {
  return (
    <div className="grid gap-1 border-b border-slate-100 px-6 py-4 last:border-b-0 sm:grid-cols-[180px_minmax(0,1fr)] sm:items-center sm:gap-4">
      <dt className="text-[15px] text-slate-500">{label}</dt>
      <dd className="break-words text-[16px] font-medium text-slate-900">{children || '-'}</dd>
    </div>
  )
}
