import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useDispatch } from 'react-redux'
import { changePassword } from '../../api/userApi'
import { errorMessage } from '../../api/axios'
import { loginSuccess } from '../../store/userSlice'
import { Alert, Button, Field, Input } from '../common/ui'
import { INVALID_PLACEHOLDER, officeBtn } from '../company/office'
import { Notice } from '../company/OfficeParts'

const EMPTY = { currentPassword: '', newPassword: '', confirm: '' }

function validate({ currentPassword, newPassword, confirm }) {
  const errs = {}
  if (!currentPassword) errs.currentPassword = '현재 비밀번호를 입력해 주세요.'
  if (newPassword.length < 8 || newPassword.length > 50) errs.newPassword = '비밀번호는 8~50자로 입력해 주세요.'
  else if (newPassword === currentPassword) errs.newPassword = '새 비밀번호는 현재 비밀번호와 달라야 합니다.'
  if (!errs.newPassword && confirm !== newPassword) errs.confirm = '새 비밀번호가 서로 다릅니다.'
  return errs
}

/*
 * 내 정보 안의 비밀번호 변경 (S3) — 화주 내 정보 · 기사 차량 · 내 정보가 같이 씀
 * 접힌 상태: 설명 한 줄 + [비밀번호 변경] → 펼치면 현재 · 새 · 새 확인
 * 성공: 서버가 새 토큰 쿠키를 내려 줌 → 이 화면은 로그인 유지, 다른 기기는 로그아웃
 * 현재 비밀번호가 틀리면 서버가 400 (401 이 아님 → 로그인 화면으로 튕기지 않음) → 그 칸에 문구
 * 포커스: 펼치면 현재 비밀번호 칸, 닫히면 [비밀번호 변경] 버튼
 * skin="office": 화주 내 정보(사무용) 겉모양. 없으면 기본(기사 화면) 그대로
 * skin="console": 기사 차량 · 내 정보 (작은모양_통일 규칙 7 · 8 · 9) — 기본과 같은 줄, 겉모양만 (버튼 48px 네모 · 칸 48px 2px 검정 · 오류 줄)
 */
export default function PasswordChangeSection({ pad = 'px-6', skin = 'default' }) {
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(EMPTY)
  const [fieldErrors, setFieldErrors] = useState({})
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const toggleRef = useRef(null)
  const currentRef = useRef(null)
  const dispatch = useDispatch()

  const start = () => {
    flushSync(() => {
      setForm(EMPTY)
      setFieldErrors({})
      setError('')
      setNotice('')
      setOpen(true)
    })
    currentRef.current?.focus()
  }

  const close = (message = '') => {
    flushSync(() => {
      setOpen(false)
      setForm(EMPTY)
      setFieldErrors({})
      setError('')
      setNotice(message)
    })
    toggleRef.current?.focus()
  }

  const onChange = (e) => {
    const { name, value } = e.target
    setForm((prev) => ({ ...prev, [name]: value }))
    setFieldErrors((prev) => {
      if (!prev[name]) return prev
      const next = { ...prev }
      delete next[name]
      return next
    })
  }

  const showFieldErrors = (formEl, errs) => {
    flushSync(() => setFieldErrors(errs))
    formEl.elements.namedItem(Object.keys(errs)[0])?.focus()
  }

  const onSubmit = async (e) => {
    e.preventDefault()
    if (saving) return
    const formEl = e.currentTarget
    setError('')
    const errs = validate(form)
    if (Object.keys(errs).length) return showFieldErrors(formEl, errs)
    setSaving(true)
    try {
      const res = await changePassword(form.currentPassword, form.newPassword)
      dispatch(loginSuccess(res.data))
      close(res.message ?? '비밀번호가 변경되었습니다.')
    } catch (err) {
      const msg = errorMessage(err)
      if (msg.includes('현재 비밀번호')) showFieldErrors(formEl, { currentPassword: msg })
      else if (msg.includes('새 비밀번호') || msg.includes('8~50자')) showFieldErrors(formEl, { newPassword: msg })
      else setError(msg)
    } finally {
      setSaving(false)
    }
  }

  // 화주 사무용: 같은 동작 · 같은 문구, 겉모양만 (office 버튼 · Field skin · 안내 한 줄)
  if (skin === 'office') {
    return (
      <section aria-labelledby="pw-change-title" className="border-t border-gray-100">
        <div className={`flex flex-wrap items-center justify-between gap-3 py-3.5 ${pad}`}>
          <div>
            <h2 id="pw-change-title" className="text-[16px] font-semibold leading-6 text-gray-900">비밀번호</h2>
            <p className="text-[15px] leading-6 text-gray-700">바꾸면 다른 기기에서는 모두 로그아웃돼요.</p>
          </div>
          {!open && <button ref={toggleRef} type="button" onClick={start} className={officeBtn('outline')}>비밀번호 변경</button>}
        </div>
        <div aria-live="polite">
          {(notice || error) && (
            <div className={`max-w-[560px] space-y-2 pb-4 ${pad}`}>
              {notice && <Notice>{notice}</Notice>}
              {error && <Notice tone="error">{error}</Notice>}
            </div>
          )}
        </div>
        {open && (
          <form onSubmit={onSubmit} noValidate className={`max-w-[560px] space-y-4 pb-5 ${pad} ${INVALID_PLACEHOLDER}`}>
            <Field skin="office" label="현재 비밀번호" required error={fieldErrors.currentPassword}>
              <Input ref={currentRef} name="currentPassword" type="password" autoComplete="current-password" value={form.currentPassword} onChange={onChange} />
            </Field>
            <Field skin="office" label="새 비밀번호" required hint="8~50자" error={fieldErrors.newPassword}>
              <Input name="newPassword" type="password" autoComplete="new-password" value={form.newPassword} onChange={onChange} />
            </Field>
            <Field skin="office" label="새 비밀번호 확인" required error={fieldErrors.confirm}>
              <Input name="confirm" type="password" autoComplete="new-password" value={form.confirm} onChange={onChange} />
            </Field>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => close()} disabled={saving} className={`${officeBtn('outline')} disabled:cursor-not-allowed`}>취소</button>
              <button type="submit" aria-busy={saving || undefined} className={officeBtn('primary')}>{saving ? '바꾸는 중…' : '변경'}</button>
            </div>
          </form>
        )}
      </section>
    )
  }

  const con = skin === 'console'
  const tone = con ? 'console' : undefined
  return (
    <section aria-labelledby="pw-change-title" className={con ? 'border-t border-neutral-300' : 'border-t border-slate-100'}>
      <div className={`flex flex-wrap items-center justify-between gap-3 py-3.5 ${pad}`}>
        <div>
          <h2 id="pw-change-title" className={con ? 'text-[17px] font-extrabold leading-6 text-neutral-900' : 'text-[15px] font-semibold text-slate-900'}>비밀번호</h2>
          <p className={con ? 'mt-0.5 text-[16px] font-semibold leading-6 text-neutral-600' : 'text-[14px] text-slate-500'}>바꾸면 다른 기기에서는 모두 로그아웃돼요.</p>
        </div>
        {!open && <Button ref={toggleRef} tone={tone} variant="outline" onClick={start}>비밀번호 변경</Button>}
      </div>
      {/* 알림 칸은 늘 그려 두고(live) 문구만 넣고 뺌. 빈 칸은 높이 0 */}
      <div className={`max-w-[560px] ${pad}`}>
        <Alert live tone={tone} type="success" className="mb-4">{notice}</Alert>
        <Alert live tone={tone} className="mb-4">{error}</Alert>
      </div>
      {open && (
        <form onSubmit={onSubmit} noValidate className={`max-w-[560px] space-y-4 pb-5 ${pad}`}>
          <Field tone={tone} label="현재 비밀번호" required error={fieldErrors.currentPassword}>
            <Input tone={tone} ref={currentRef} name="currentPassword" type="password" autoComplete="current-password" value={form.currentPassword} onChange={onChange} />
          </Field>
          <Field tone={tone} label="새 비밀번호" required hint="8~50자" error={fieldErrors.newPassword}>
            <Input tone={tone} name="newPassword" type="password" autoComplete="new-password" value={form.newPassword} onChange={onChange} />
          </Field>
          <Field tone={tone} label="새 비밀번호 확인" required error={fieldErrors.confirm}>
            <Input tone={tone} name="confirm" type="password" autoComplete="new-password" value={form.confirm} onChange={onChange} />
          </Field>
          <div className={con ? 'flex justify-end gap-2 pt-1 max-sm:[&>button]:flex-1' : 'flex justify-end gap-2 pt-1'}>
            <Button tone={tone} type="button" variant="outline" onClick={() => close()} disabled={saving}>취소</Button>
            <Button tone={tone} type="submit" busy={saving}>{saving ? '바꾸는 중…' : '변경'}</Button>
          </div>
        </form>
      )}
    </section>
  )
}
