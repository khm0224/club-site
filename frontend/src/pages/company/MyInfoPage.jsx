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
import { PROFILE_MSG, profileChange, profileFieldOf, savedMessage, validateProfile } from '../../components/account/profileForm'
import { needsReverify, useLayoutMe } from '../../components/verification/useLayoutMe'
import { Field, Input, Loading } from '../../components/common/ui'
import { UnderlineTabs } from '../../components/company/OfficeFilters'
import OfficeToast from '../../components/company/OfficeToast'
import { BlockedNotice, LabelValueList, NeutralChip, Notice, OfficeHead, OfficeIcon } from '../../components/company/OfficeParts'
import { CARD, ENTER, INVALID_PLACEHOLDER, enterDelay, officeBtn } from '../../components/company/office'
import { VERIFY_STATUS, bizFormat, fullDate, fullDateTime, phoneFormat } from '../../utils/format'

// 고객센터 번호. 아직 없어서 null → "준비 중" 글자로 보여 줌 (번호를 넣으면 전화 링크로 바뀜)
const SUPPORT_PHONE = null

/*
 * 화주(회사 · 개인) 내 정보 — 사무용 겉모양. 한 화면에 다 늘어놓지 않게
 * 맨 위 프로필 띠(이니셜 · 이름 · 인증 칩 · 이메일 · 회사 · 가입일) → 밑줄 탭 [담당자 | 회사 | 인증] (개인 화주는 회사 탭 없음)
 * 탭은 주소 ?tab=company · verify 로 기억 (새로고침 · 뒤로가기 유지). 탭을 바꿔도 고치던 내용은 남음
 * 고칠 수 있는 건 이름 · 이메일 · 연락처 (4-3) → 담당자 탭에만 "수정"
 * 회사 탭 = 회사 정보를 보는 유일한 곳 (예전 /company/info 는 여기로 넘어옴): 읽기만 · 자물쇠 + 고객센터 한 줄 + 관련 화면 바로가기
 * 이름 · 연락처를 바꾸면 서버가 본인인증을 초기화 → 저장 전 주의 안내, 저장 뒤 같은 안내를 남겨 둠 + 인증 탭 정보 다시 불러옴
 * 그 밖의 저장 성공은 오른쪽 아래 알림
 * 불러오기: 내 정보 · 인증 정보를 따로. 인증 정보만 실패하면 인증 탭 안에서만 오류 + 다시 불러오기
 * 포커스: 수정 → 이름 칸, 취소 · 저장 끝 → "수정" 버튼 (body 로 떨어지지 않게)
 * 데이터: getMe() / getMyVerification() / updateMe({ name, email, phone, currentPassword }). 폼 검사는 components/account/profileForm.js
 */
// 인증 상태 칩: 화주가 할 일이 있는 상태(미승인 · 거절)만 주황 글자
const ATTENTION = new Set(['NOT_SUBMITTED', 'NOT_APPROVED', 'REJECTED'])
function VerifyChip({ status }) {
  return <NeutralChip attention={ATTENTION.has(status)}>{VERIFY_STATUS[status]?.label ?? status}</NeutralChip>
}
const Num = ({ children }) => <span className="tabular-nums">{children || '-'}</span>
const dash = (v) => v || '-'

export default function MyInfoPage() {
  const [me, setMe] = useState(null)
  const [meError, setMeError] = useState('')
  const [retryingMe, setRetryingMe] = useState(false)
  const [verification, setVerification] = useState(null)
  const [verifyError, setVerifyError] = useState('')
  const [retryingVerify, setRetryingVerify] = useState(false)
  const [error, setError] = useState('') // 저장 오류 중 칸을 못 찾은 것
  const [reverifyNotice, setReverifyNotice] = useState(false) // 저장 뒤 본인인증이 풀림
  const [toast, setToast] = useState(null)
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({ name: '', email: '', phone: '', currentPassword: '' })
  const [fieldErrors, setFieldErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const editBtnRef = useRef(null)
  const firstRef = useRef(null)
  const headingRef = useRef(null)
  const dispatch = useDispatch()
  const [params, setParams] = useSearchParams()
  const { reloadMe } = useLayoutMe()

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

  // 수정 시작: 지금 값으로 폼 채우고 첫 칸(이름)으로
  const startEdit = () => {
    flushSync(() => {
      setForm({ name: me.name ?? '', email: me.email ?? '', phone: me.phone ?? '', currentPassword: '' })
      setFieldErrors({})
      setError('')
      setReverifyNotice(false)
      setEditing(true)
    })
    firstRef.current?.focus()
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
    const next = { name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim() }
    // 이름 · 이메일 · 연락처 중 하나라도 바꾸면 현재 비밀번호 확인 (보안 14-9 · REPORT 9, 서버도 확인)
    const { changed, emailChanged } = profileChange(me, next)
    const errs = validateProfile({ ...next, currentPassword: form.currentPassword }, { needPassword: changed, emailChanged })
    if (Object.keys(errs).length) return showFieldErrors(formEl, errs)

    // 바뀐 게 없으면 요청 없이 닫기만
    if (!changed) return closeEdit()

    setSaving(true)
    try {
      const res = await updateMe({ ...next, currentPassword: form.currentPassword })
      dispatch(updateUser({ email: res.data.email, name: res.data.name })) // 사이드바 이름 · 이메일도 바로 바뀌게
      const reverify = me.phoneVerified && !res.data.phoneVerified
      const msg = savedMessage(me, res.data)
      closeEdit(() => {
        // 본인인증이 풀렸으면 안내를 남겨 둠 (할 일이 생겼으니), 아니면 오른쪽 아래 알림
        if (msg === PROFILE_MSG.savedReverify) setReverifyNotice(true)
        else setToast({ id: Date.now(), text: msg })
        setMe(res.data)
      })
      if (reverify) {
        retryVerify() // 인증 탭의 본인인증 정보도 새 값으로
        reloadMe() // 레이아웃의 내 정보도 → 맨 위 안내 띠가 바로 뜸
      }
    } catch (err) {
      const msg = errorMessage(err)
      const field = profileFieldOf(msg)
      if (field) showFieldErrors(formEl, { [field]: msg })
      else setError(msg)
    } finally {
      setSaving(false)
    }
  }

  const closeToast = (hadFocus) => {
    setToast(null)
    if (hadFocus) (editBtnRef.current ?? headingRef.current)?.focus()
  }

  const head = <OfficeHead headingRef={headingRef} title="내 정보" desc="이름 · 이메일 · 연락처 · 비밀번호는 담당자 탭에서 바로 바꿀 수 있어요." className={ENTER} style={enterDelay(0)} />

  if (!me) {
    if (!meError && !retryingMe) return <Loading />
    // 처음 불러오기 실패: 제목은 두고 오류 + 다시 불러오기 (빈 판은 그리지 않음)
    return (
      <div className="max-w-[1080px]">
        {head}
        <div aria-live="polite" className="mt-5"><BlockedNotice message={meError || '내 정보를 다시 불러오는 중이에요.'} onRetry={retryMe} busy={retryingMe} /></div>
      </div>
    )
  }

  const c = me.company
  const approved = me.verificationStatus === 'APPROVED'
  const reverifyNeeded = needsReverify(me)

  const TABS = [
    { value: 'me', label: c ? '담당자' : '내 정보' },
    ...(c ? [{ value: 'company', label: '회사' }] : []),
    { value: 'verify', label: '인증' },
  ]
  const tab = TABS.some((t) => t.value === params.get('tab')) ? params.get('tab') : 'me'
  const setTab = (v) => setParams(v === 'me' ? {} : { tab: v }, { replace: true })
  const panel = { id: 'myinfo-panel', role: 'tabpanel', 'aria-labelledby': `myinfo-tab-${tab}` }
  // 저장 전 주의: 본인인증을 마친 사람이 이름이나 연락처를 바꾸는 중일 때만
  const willReset = editing && me.phoneVerified && (form.name.trim() !== (me.name ?? '') || form.phone.trim() !== (me.phone ?? ''))

  return (
    <div className="max-w-[1080px]">
      {head}

      {/* 프로필 띠 */}
      <section aria-label="프로필" className={`mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 px-5 py-4 sm:px-6 ${CARD} ${ENTER}`} style={enterDelay(1)}>
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-gray-100 text-[22px] font-bold text-gray-700" aria-hidden="true">
          {(me.name ?? '?').slice(0, 1)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2.5 text-[20px] font-bold leading-7 text-gray-900">{me.name}<VerifyChip status={me.verificationStatus} /></p>
          <p className="truncate text-[15px] leading-6 text-gray-700">{me.email}</p>
        </div>
        <p className="flex w-full flex-wrap items-center gap-x-3 text-[14px] leading-5 text-gray-600 sm:w-auto sm:justify-end">
          <b className="font-semibold text-gray-900">{c ? c.companyName : '개인 화주'}</b>
          <span className="border-l border-gray-300 pl-3">가입 <span className="tabular-nums">{fullDate(me.createdAt)}</span></span>
        </p>
      </section>

      {/* 탭 판 */}
      <section aria-label="내 정보" className={`mt-4 overflow-hidden ${CARD} ${ENTER}`} style={enterDelay(2)}>
        {/* 탭 첫 글자를 아래 내용(px-5 · sm:px-6)과 같은 선에. 탭 바닥선은 판 폭 전체로 (안쪽 선은 끄고 바깥 테두리로) */}
        <div className="border-b border-gray-200 px-5 pt-1 sm:px-6 [&_[role=tablist]]:shadow-none">
          <UnderlineTabs label="내 정보" items={TABS} value={tab} idPrefix="myinfo-tab" panelId="myinfo-panel" onChange={setTab} />
        </div>

        {tab === 'me' && (
          <div {...panel}>
            <PanelHead desc="이름, 로그인 아이디(이메일), 연락받을 번호예요."
              action={!editing && <button ref={editBtnRef} type="button" onClick={startEdit} className={officeBtn('outline')}>수정</button>} />
            <div aria-live="polite">
              {(error || reverifyNotice) && (
                <div className="space-y-2 px-5 pt-4 sm:px-6">
                  {error && <Notice tone="error">{error}</Notice>}
                  {reverifyNotice && (
                    <Notice tone="warn" action={<Link to="/company/verify" className={officeBtn('outline')}>본인인증 다시 하기</Link>}>{PROFILE_MSG.savedReverify}</Notice>
                  )}
                </div>
              )}
            </div>
            {editing ? (
              <form onSubmit={onSubmit} noValidate className={`max-w-[560px] space-y-4 px-5 py-5 sm:px-6 ${INVALID_PLACEHOLDER}`}>
                <Field skin="office" label="이름" required error={fieldErrors.name}>
                  <Input ref={firstRef} name="name" value={form.name} onChange={onChange} required maxLength={100} autoComplete="name" />
                </Field>
                <Field skin="office" label="이메일 (로그인 아이디)" required error={fieldErrors.email}>
                  <Input name="email" type="email" value={form.email} onChange={onChange} required maxLength={255} autoComplete="email" />
                </Field>
                <Field skin="office" label="연락처" required error={fieldErrors.phone}>
                  <Input name="phone" value={form.phone} onChange={onChange} placeholder="010-1234-5678" inputMode="numeric" required />
                </Field>
                {profileChange(me, { name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim() }).changed && (
                  <Field skin="office" label="현재 비밀번호" required hint={PROFILE_MSG.passwordHint} error={fieldErrors.currentPassword}>
                    <Input name="currentPassword" type="password" value={form.currentPassword} onChange={onChange} required autoComplete="current-password" />
                  </Field>
                )}
                <div className="pt-1">
                  <div aria-live="polite">{willReset && <Notice tone="warn" className="mb-4">이름이나 연락처를 바꾸면 본인인증을 다시 해야 해요.</Notice>}</div>
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => closeEdit()} disabled={saving} className={`${officeBtn('outline')} disabled:cursor-not-allowed`}>취소</button>
                    <button type="submit" aria-busy={saving || undefined} className={officeBtn('primary')}>{saving ? '저장 중…' : '저장'}</button>
                  </div>
                </div>
              </form>
            ) : (
              <LabelValueList className="px-5 sm:px-6" rows={[
                ['이름', dash(me.name)],
                ['이메일', dash(me.email)],
                ['연락처', <Num key="p">{me.phone}</Num>],
              ]} />
            )}
            <PasswordChangeSection skin="office" pad="px-5 sm:px-6" />
            <WithdrawSection skin="office" pad="px-5 sm:px-6" />
          </div>
        )}

        {tab === 'company' && c && (
          <div {...panel}>
            <PanelHead desc="사업자 정보는 고객센터를 통해서만 바꿀 수 있어요." action={
              <span className="inline-flex items-center gap-1.5 text-[14px] font-medium text-gray-600"><OfficeIcon name="lock" size={16} />수정 불가</span>
            } />
            <LabelValueList className="px-5 sm:px-6" rows={[
              ['회사명', dash(c.companyName)],
              ['사업자등록번호', <Num key="b">{bizFormat(c.businessNumber)}</Num>],
              ['대표자', dash(c.representativeName)],
              ['전화번호', <Num key="p">{c.phone}</Num>],
              ['주소', dash(c.address)],
            ]} />
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-gray-100 px-5 py-4 sm:px-6">
              <Notice>
                회사 정보를 바꿔야 하면 고객센터로 연락해 주세요.{' '}
                {SUPPORT_PHONE
                  ? <a href={`tel:${SUPPORT_PHONE}`} className="rounded font-semibold tabular-nums text-gray-900 underline underline-offset-4">{SUPPORT_PHONE}</a>
                  : '고객센터 번호는 준비 중이에요.'}
              </Notice>
              <nav aria-label="관련 화면" className="flex flex-wrap gap-2">
                <Link to="/company/me?tab=verify" replace className={officeBtn('outline')}>인증 정보 보기</Link>
                <Link to="/company/vehicles" className={officeBtn('outline')}>회사 차량 관리</Link>
              </nav>
            </div>
          </div>
        )}

        {tab === 'verify' && (
          <div {...panel}>
            <PanelHead
              desc={approved ? '인증을 마쳐서 운송 요청을 등록할 수 있어요.' : '인증을 마쳐야 운송 요청을 등록할 수 있어요.'}
              action={
                <Link to="/company/verify" className={officeBtn(approved && !reverifyNeeded ? 'outline' : 'primary')}>
                  {reverifyNeeded ? '본인인증 다시 하기' : approved ? '인증 정보' : '인증하기'}
                </Link>
              }
            />
            {/* 상태 · 본인인증 · 사업자 인증은 내 정보(getMe)에서 → 인증 정보 요청이 실패해도 보임 */}
            <LabelValueList className="px-5 sm:px-6" rows={[
              // 값 칸은 글자로 (칩 안쪽 여백 때문에 아래 "완료"와 왼쪽 끝이 어긋나서). 할 일이 있는 상태만 주황
              ['상태', <span key="s" className={ATTENTION.has(me.verificationStatus) ? 'text-amber-800' : undefined}>{VERIFY_STATUS[me.verificationStatus]?.label ?? me.verificationStatus}</span>],
              ['본인인증', me.phoneVerified ? '완료' : '미완료'],
              ...(c ? [['사업자 인증', approved ? '완료' : '미완료']] : []),
              ...(approved && verification ? [['인증 시각', <Num key="t">{fullDateTime(verification.verifiedAt)}</Num>]] : []),
              ...(verification?.verificationStatus === 'REJECTED' ? [['거절 사유', dash(verification.rejectionReason)]] : []),
            ]} />
            <div aria-live="polite">
              {(verifyError || retryingVerify) && (
                <div className="border-t border-gray-100 px-5 py-4 sm:px-6">
                  <Notice tone="error" action={
                    <button type="button" aria-busy={retryingVerify || undefined} onClick={retryingVerify ? undefined : retryVerify} className={officeBtn('outline')}>
                      {retryingVerify ? '불러오는 중…' : '다시 불러오기'}
                    </button>
                  }>{verifyError || '인증 정보를 다시 불러오는 중이에요.'}</Notice>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      <OfficeToast toast={toast} onClose={closeToast} />
    </div>
  )
}

/** 탭 안 머리줄: 설명 한 줄 + 오른쪽 버튼 */
function PanelHead({ desc, action }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-3 sm:px-6">
      <p className="text-[15px] leading-6 text-gray-700">{desc}</p>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}
