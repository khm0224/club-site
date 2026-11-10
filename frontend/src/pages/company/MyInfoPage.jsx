import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link, useSearchParams } from 'react-router-dom'
import { useDispatch } from 'react-redux'
import { getMe, updateMe } from '../../api/userApi'
import { getMyVerification } from '../../api/verificationApi'
import { errorMessage } from '../../api/axios'
import { updateUser } from '../../store/userSlice'
import PasswordChangeSection from '../../components/account/PasswordChangeSection'
import WithdrawSection from '../../components/account/WithdrawSection'
import { Alert, Button, Field, FOCUS, InfoRow, Input, LineIcon, Loading, PageHead, Tabs, VerifyBadge } from '../../components/common/ui'
import { bizFormat, fullDate, fullDateTime, phoneFormat } from '../../utils/format'

// 고객센터 번호. 아직 없어서 null → "준비 중" 글자로 보여 줌 (번호를 넣으면 전화 링크로 바뀜)
const SUPPORT_PHONE = null

// 검사 문구는 백엔드 MyInfoUpdateRequest 문구와 같게
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/ // 회원가입과 같은 식
const PHONE_RE = /^01\d-\d{3,4}-\d{4}$/
const MSG = {
  emailEmpty: '이메일을 입력해 주세요.',
  emailFormat: '이메일 형식이 올바르지 않습니다.',
  emailLong: '이메일은 255자 이하로 입력해 주세요.',
  phoneEmpty: '연락처를 입력해 주세요.',
  phoneFormat: '연락처는 010-1234-5678 형식으로 입력해 주세요.',
}
// 서버는 칸 이름 없이 문구만 보냄 → 문구 속 단어로 칸을 찾음 (못 찾으면 위 Alert)
const SERVER_FIELD = [
  ['email', '이메일'],
  ['phone', '연락처'],
]

// 화면 순서대로 검사 (객체 순서 = 칸 순서 → 첫 오류 칸에 포커스)
function validate({ email, phone }) {
  const errs = {}
  if (!email) errs.email = MSG.emailEmpty
  else if (email.length > 255) errs.email = MSG.emailLong
  else if (!EMAIL_RE.test(email)) errs.email = MSG.emailFormat
  if (!phone) errs.phone = MSG.phoneEmpty
  else if (!PHONE_RE.test(phone)) errs.phone = MSG.phoneFormat
  return errs
}

/*
 * 화주(회사 · 개인) 내 정보 — 한 화면에 다 늘어놓지 않게
 * 맨 위 프로필 띠(이니셜 · 이름 · 회사 · 가입일 · 인증 배지) → 탭 [담당자 | 회사 | 인증] (개인 화주는 회사 탭 없음)
 * 탭은 주소 ?tab=company · verify 로 기억 (새로고침 · 뒤로가기 유지). 탭을 바꿔도 고치던 내용은 남음
 * 고칠 수 있는 건 이메일 · 연락처뿐 → 담당자 탭에만 "수정", 회사 탭은 자물쇠 + 고객센터 한 줄
 * 불러오기: 내 정보 · 인증 정보를 따로. 인증 정보만 실패하면 인증 탭 안에서만 오류 + 다시 불러오기
 * 포커스: 수정 → 이메일 칸, 취소 · 저장 끝 → "수정" 버튼 (body 로 떨어지지 않게)
 * 데이터: getMe() / getMyVerification() / updateMe({ email, phone }) 그대로
 */
export default function MyInfoPage() {
  const [me, setMe] = useState(null)
  const [meError, setMeError] = useState('')
  const [retryingMe, setRetryingMe] = useState(false)
  const [verification, setVerification] = useState(null)
  const [verifyError, setVerifyError] = useState('')
  const [retryingVerify, setRetryingVerify] = useState(false)
  const [error, setError] = useState('') // 저장 오류 중 칸을 못 찾은 것
  const [notice, setNotice] = useState('')
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({ email: '', phone: '' })
  const [fieldErrors, setFieldErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const editBtnRef = useRef(null)
  const emailRef = useRef(null)
  const dispatch = useDispatch()
  const [params, setParams] = useSearchParams()

  // 처음 한 번: 둘을 따로 (하나가 실패해도 다른 하나는 그림)
  useEffect(() => {
    getMe().then((res) => setMe(res.data)).catch((err) => setMeError(errorMessage(err)))
    getMyVerification().then((res) => setVerification(res.data)).catch((err) => setVerifyError(errorMessage(err)))
  }, [])

  // 다시 불러오기: 오류를 비웠다가 실패하면 다시 채움 → 화면 읽기 프로그램이 오류를 다시 읽음
  const retryMe = async () => {
    setRetryingMe(true)
    setMeError('')
    try {
      setMe((await getMe()).data)
    } catch (err) {
      setMeError(errorMessage(err))
    } finally {
      setRetryingMe(false)
    }
  }
  const retryVerify = async () => {
    setRetryingVerify(true)
    setVerifyError('')
    try {
      setVerification((await getMyVerification()).data)
    } catch (err) {
      setVerifyError(errorMessage(err))
    } finally {
      setRetryingVerify(false)
    }
  }

  // 수정 시작: 지금 값으로 폼 채우고 이메일 칸으로
  const startEdit = () => {
    flushSync(() => {
      setForm({ email: me.email ?? '', phone: me.phone ?? '' })
      setFieldErrors({})
      setError('')
      setNotice('')
      setEditing(true)
    })
    emailRef.current?.focus()
  }

  // 편집 닫기: "수정" 버튼으로 포커스 (모으는 setState 는 flushSync 안에서)
  const closeEdit = (more) => {
    flushSync(() => {
      setEditing(false)
      setFieldErrors({})
      setError('')
      more?.()
    })
    editBtnRef.current?.focus()
  }

  const onChange = (e) => {
    const { name, value } = e.target
    setForm((prev) => ({ ...prev, [name]: name === 'phone' ? phoneFormat(value) : value }))
    // 고치기 시작한 칸의 오류는 지움
    setFieldErrors((prev) => {
      if (!prev[name]) return prev
      const next = { ...prev }
      delete next[name]
      return next
    })
  }

  // 오류 문구를 칸에 붙인 뒤(aria-describedby 연결까지 끝난 다음) 첫 오류 칸에 포커스
  const showFieldErrors = (formEl, errs) => {
    flushSync(() => setFieldErrors(errs))
    const first = Object.keys(errs)[0]
    if (first) formEl.elements.namedItem(first)?.focus()
  }

  const onSubmit = async (e) => {
    e.preventDefault()
    if (saving) return
    const formEl = e.currentTarget
    setError('')
    const next = { email: form.email.trim(), phone: form.phone.trim() }
    const errs = validate(next)
    if (Object.keys(errs).length) return showFieldErrors(formEl, errs)

    // 바뀐 게 없으면 요청 없이 닫기만
    const emailChanged = next.email !== (me.email ?? '')
    if (!emailChanged && next.phone === (me.phone ?? '')) return closeEdit()

    setSaving(true)
    try {
      const res = await updateMe(next)
      dispatch(updateUser({ email: res.data.email })) // 사이드바 이메일도 바로 바뀌게
      closeEdit(() => {
        setMe(res.data)
        setNotice(emailChanged ? '내 정보가 수정되었습니다. 다음 로그인부터 바뀐 이메일로 로그인해 주세요.' : '내 정보가 수정되었습니다.')
      })
    } catch (err) {
      const msg = errorMessage(err)
      const field = SERVER_FIELD.find(([, word]) => msg.includes(word))?.[0]
      if (field) showFieldErrors(formEl, { [field]: msg })
      else setError(msg)
    } finally {
      setSaving(false)
    }
  }

  const head = <PageHead icon={<LineIcon d="M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0" />} group="계정" title="내 정보" desc="이메일 · 연락처 · 비밀번호는 담당자 탭에서 바로 바꿀 수 있어요." />

  if (!me) {
    if (!meError && !retryingMe) return <Loading />
    // 처음 불러오기 실패: 제목은 두고 오류 + 다시 불러오기 (빈 판은 그리지 않음)
    return (
      <div className="max-w-[1080px]">
        {head}
        <Alert live>{meError}</Alert>
        <div className="mt-3">
          <Button variant="outline" busy={retryingMe} onClick={retryMe}>다시 불러오기</Button>
        </div>
      </div>
    )
  }

  const c = me.company
  const approved = me.verificationStatus === 'APPROVED'

  const TABS = [
    { value: 'me', label: c ? '담당자' : '내 정보' },
    ...(c ? [{ value: 'company', label: '회사' }] : []),
    { value: 'verify', label: '인증' },
  ]
  const tab = TABS.some((t) => t.value === params.get('tab')) ? params.get('tab') : 'me'
  const panel = { id: 'myinfo-panel', role: 'tabpanel', 'aria-labelledby': `myinfo-tab-${tab}` }
  const lock = (
    <span className="inline-flex items-center gap-1.5 text-[14px] text-slate-500">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3" /></svg>
      수정 불가
    </span>
  )
  // 번호가 생기면 전화 링크, 없으면 평범한 글자
  const support = (linkClass) =>
    SUPPORT_PHONE
      ? <a href={`tel:${SUPPORT_PHONE}`} className={`rounded font-semibold tabular-nums text-slate-800 underline underline-offset-4 ${linkClass} ${FOCUS}`}>{SUPPORT_PHONE}</a>
      : <span>고객센터 번호는 준비 중이에요.</span>

  return (
    <div className="max-w-[1080px]">
      {head}

      {/*
        알림: 두 칸 다 늘 그려 두고(live) 문구만 넣고 뺌. 빈 칸은 높이 0 이라 PageHead 아래 여백과 겹쳐 간격이 그대로.
        space-y 대신 둘 다 있을 때만 성공 문구에 mt-2 (빈 칸 사이에 8px 이 생기지 않게)
      */}
      <div className="mb-4">
        <Alert live>{error}</Alert>
        <Alert live type="success" className={error ? 'mt-2' : ''}>{notice}</Alert>
      </div>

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
        <Tabs inCard label="내 정보" items={TABS} value={tab} idPrefix="myinfo-tab" panelId="myinfo-panel" onChange={(v) => setParams(v === 'me' ? {} : { tab: v }, { replace: true })} />

        {tab === 'me' && (
          <div {...panel}>
            <PanelHead desc="로그인 아이디(이메일)와 연락받을 번호예요." action={!editing && <Button ref={editBtnRef} variant="outline" onClick={startEdit}>수정</Button>} />
            {editing ? (
              <form onSubmit={onSubmit} noValidate className="max-w-[560px] space-y-4 px-6 py-5">
                <Field label="이메일 (로그인 아이디)" required error={fieldErrors.email}>
                  <Input ref={emailRef} name="email" type="email" value={form.email} onChange={onChange} required maxLength={255} autoComplete="email" />
                </Field>
                <Field label="연락처" required error={fieldErrors.phone}>
                  <Input name="phone" value={form.phone} onChange={onChange} placeholder="010-1234-5678" inputMode="numeric" required />
                </Field>
                <div className="flex justify-end gap-2 pt-1">
                  <Button type="button" variant="outline" onClick={() => closeEdit()} disabled={saving}>취소</Button>
                  <Button type="submit" busy={saving}>{saving ? '저장 중…' : '저장'}</Button>
                </div>
              </form>
            ) : (
              <dl>
                <InfoRow w={180} label="이름">{me.name}</InfoRow>
                <InfoRow w={180} label="이메일">{me.email}</InfoRow>
                <InfoRow w={180} label="연락처"><Num>{me.phone}</Num></InfoRow>
              </dl>
            )}
            <PasswordChangeSection />
            <WithdrawSection />

          </div>
        )}

        {tab === 'company' && c && (
          <div {...panel}>
            <PanelHead desc="사업자 정보는 고객센터를 통해서만 바꿀 수 있어요." action={lock} />
            <dl>
              <InfoRow w={180} label="회사명">{c.companyName}</InfoRow>
              <InfoRow w={180} label="사업자등록번호"><Num>{bizFormat(c.businessNumber)}</Num></InfoRow>
              <InfoRow w={180} label="대표자">{c.representativeName}</InfoRow>
              <InfoRow w={180} label="전화번호"><Num>{c.phone}</Num></InfoRow>
              <InfoRow w={180} label="주소">{c.address}</InfoRow>
            </dl>
            <p className="flex flex-wrap items-center gap-x-2 border-t border-slate-100 px-6 py-4 text-[14px] text-slate-500">
              회사 정보를 바꿔야 하면 고객센터로 연락해 주세요.
              {support('hover:text-slate-950')}
            </p>
          </div>
        )}

        {tab === 'verify' && (
          <div {...panel}>
            <PanelHead
              desc={approved ? '인증을 마쳐서 운송 요청을 등록할 수 있어요.' : '인증을 마쳐야 운송 요청을 등록할 수 있어요.'}
              action={
                <Link to="/company/verify" className={`inline-flex h-10 items-center rounded-lg px-4 text-[14px] font-semibold ${approved ? 'text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50' : 'bg-indigo-700 text-white hover:bg-indigo-800'} ${FOCUS}`}>
                  {approved ? '인증 정보' : '인증하기'}
                </Link>
              }
            />
            {/* 상태 · 본인인증 · 사업자 인증은 내 정보(getMe)에서 → 인증 정보 요청이 실패해도 보임 */}
            <dl>
              <InfoRow w={180} label="상태"><VerifyBadge status={me.verificationStatus} /></InfoRow>
              <InfoRow w={180} label="본인인증">{me.phoneVerified ? '완료' : '미완료'}</InfoRow>
              {c && <InfoRow w={180} label="사업자 인증">{approved ? '완료' : '미완료'}</InfoRow>}
              {approved && verification && <InfoRow w={180} label="인증 시각"><Num>{fullDateTime(verification.verifiedAt)}</Num></InfoRow>}
              {verification?.verificationStatus === 'REJECTED' && <InfoRow w={180} label="거절 사유">{verification.rejectionReason}</InfoRow>}
            </dl>
            {(verifyError || retryingVerify) && (
              <div className="border-t border-slate-100 px-6 py-4">
                <Alert live>{verifyError}</Alert>
                <div className="mt-3">
                  <Button variant="outline" busy={retryingVerify} onClick={retryVerify}>다시 불러오기</Button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {!c && (
        <p className="mt-4 text-[14px] text-slate-500">
          이름을 바꿔야 하면 고객센터로 연락해 주세요. {support('')}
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
