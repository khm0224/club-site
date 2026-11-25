import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useDispatch } from 'react-redux'
import { updateMe } from '../../api/userApi'
import { errorMessage } from '../../api/axios'
import { updateUser } from '../../store/userSlice'
import { phoneFormat } from '../../utils/format'
import { Alert, Button, Field, Input } from '../common/ui'
import { PROFILE_MSG, profileChange, profileFieldOf, savedMessage, validateProfile } from './profileForm'

/*
 * 내 정보 수정 (4-3) — 기사 차량 · 내 정보 탭 (화주 내 정보는 같은 검사를 쓰는 자체 폼)
 * 접힌 상태: 설명 한 줄 + [내 정보 수정] → 펼치면 이름 · 이메일 · 연락처
 * 이름 · 연락처를 바꾸면 서버가 본인인증을 초기화 → 저장 뒤 안내
 * 이름 · 이메일 · 연락처 중 하나라도 바꾸면 맨 아래에 현재 비밀번호 칸이 나타남 (보안 14-9 · REPORT 9, 서버도 확인)
 * nameLocked(인증이 끝난 기사): 이름 칸 잠금 — 면허 · 자격을 그 이름으로 확인했으므로 서버도 400
 * 성공: onSaved(새 내 정보) + 화면 상태(redux)의 이름 · 이메일 갱신(헤더 표시)
 * 포커스: 펼치면 첫 입력 칸, 닫히면 [내 정보 수정] 버튼 (PasswordChangeSection 과 같음)
 * skin="console": 기사 차량 · 내 정보 (작은모양_통일 규칙 7 · 8 · 9) — 겉모양만, 동작 · 문구는 같음. 없으면 기본 그대로
 */
export default function ProfileEditSection({ me, onSaved, nameLocked = false, pad = 'px-6', skin }) {
  const con = skin === 'console'
  const tone = con ? 'console' : undefined
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ name: '', email: '', phone: '', currentPassword: '' })
  const [fieldErrors, setFieldErrors] = useState({})
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const toggleRef = useRef(null)
  const formRef = useRef(null)
  const dispatch = useDispatch()

  const start = () => {
    flushSync(() => {
      setForm({ name: me.name ?? '', email: me.email ?? '', phone: me.phone ?? '', currentPassword: '' })
      setFieldErrors({})
      setError('')
      setNotice('')
      setOpen(true)
    })
    formRef.current?.elements.namedItem(nameLocked ? 'email' : 'name')?.focus()
  }

  const close = (message = '') => {
    flushSync(() => {
      setOpen(false)
      setFieldErrors({})
      setError('')
      setNotice(message)
    })
    toggleRef.current?.focus()
  }

  const onChange = (e) => {
    const { name, value } = e.target
    setForm((prev) => ({ ...prev, [name]: name === 'phone' ? phoneFormat(value) : value }))
    setFieldErrors((prev) => {
      if (!prev[name]) return prev
      const next = { ...prev }
      delete next[name]
      return next
    })
  }

  const showFieldErrors = (errs) => {
    flushSync(() => setFieldErrors(errs))
    formRef.current?.elements.namedItem(Object.keys(errs)[0])?.focus()
  }

  const onSubmit = async (e) => {
    e.preventDefault()
    if (saving) return
    setError('')
    const next = { name: nameLocked ? me.name : form.name.trim(), email: form.email.trim(), phone: form.phone.trim() }
    const { changed, emailChanged } = profileChange(me, next)
    const errs = validateProfile({ ...next, currentPassword: form.currentPassword }, { needPassword: changed, emailChanged })
    if (Object.keys(errs).length) return showFieldErrors(errs)
    if (!changed) return close()

    setSaving(true)
    try {
      const res = await updateMe({ ...next, currentPassword: form.currentPassword })
      dispatch(updateUser({ email: res.data.email, name: res.data.name }))
      close(savedMessage(me, res.data))
      onSaved?.(res.data)
    } catch (err) {
      const msg = errorMessage(err)
      const field = profileFieldOf(msg)
      // 잠긴 이름 칸은 포커스를 못 받으므로 위 Alert 로
      if (field && !(field === 'name' && nameLocked)) showFieldErrors({ [field]: msg })
      else setError(msg)
    } finally {
      setSaving(false)
    }
  }

  const reverifyHint = me.phoneVerified ? PROFILE_MSG.reverifyHint : undefined
  const changing = open && profileChange(me, {
    name: nameLocked ? (me.name ?? '') : form.name.trim(), email: form.email.trim(), phone: form.phone.trim(),
  }).changed

  return (
    <section aria-labelledby="profile-edit-title" className={con ? 'border-t border-neutral-300' : 'border-t border-slate-100'}>
      <div className={`flex flex-wrap items-center justify-between gap-3 py-3.5 ${pad}`}>
        <div>
          <h2 id="profile-edit-title" className={con ? 'text-[17px] font-extrabold leading-6 text-neutral-900' : 'text-[15px] font-semibold text-slate-900'}>이름 · 이메일 · 연락처</h2>
          <p className={con ? 'mt-0.5 text-[16px] font-semibold leading-6 text-neutral-600' : 'text-[14px] text-slate-500'}>이름이나 연락처를 바꾸면 본인인증을 다시 해야 해요.</p>
        </div>
        {!open && <Button ref={toggleRef} tone={tone} variant="outline" onClick={start}>내 정보 수정</Button>}
      </div>
      {/* 알림 칸은 늘 그려 두고(live) 문구만 넣고 뺌. 빈 칸은 높이 0 */}
      <div className={`max-w-[560px] ${pad}`}>
        <Alert live tone={tone} type="success" className="mb-4">{notice}</Alert>
        <Alert live tone={tone} className="mb-4">{error}</Alert>
      </div>
      {open && (
        <form ref={formRef} onSubmit={onSubmit} noValidate className={`max-w-[560px] space-y-4 pb-5 ${pad}`}>
          <Field tone={tone} label="이름" required={!nameLocked} error={fieldErrors.name}
            hint={nameLocked ? '기사 인증이 끝난 뒤에는 이름을 바꿀 수 없어요. 바꿔야 하면 고객센터로 문의해 주세요.' : reverifyHint}>
            <Input tone={tone} name="name" value={nameLocked ? (me.name ?? '') : form.name} onChange={onChange} disabled={nameLocked} maxLength={100} autoComplete="name" />
          </Field>
          <Field tone={tone} label="이메일 (로그인 아이디)" required error={fieldErrors.email}>
            <Input tone={tone} name="email" type="email" value={form.email} onChange={onChange} maxLength={255} autoComplete="email" />
          </Field>
          <Field tone={tone} label="연락처" required hint={reverifyHint} error={fieldErrors.phone}>
            <Input tone={tone} name="phone" value={form.phone} onChange={onChange} placeholder="010-1234-5678" inputMode="numeric" />
          </Field>
          {changing && (
            <Field tone={tone} label="현재 비밀번호" required hint={PROFILE_MSG.passwordHint} error={fieldErrors.currentPassword}>
              <Input tone={tone} name="currentPassword" type="password" value={form.currentPassword} onChange={onChange} autoComplete="current-password" />
            </Field>
          )}
          <div className={con ? 'flex justify-end gap-2 pt-1 max-sm:[&>button]:flex-1' : 'flex justify-end gap-2 pt-1'}>
            <Button tone={tone} type="button" variant="outline" onClick={() => close()} disabled={saving}>취소</Button>
            <Button tone={tone} type="submit" busy={saving}>{saving ? '저장 중…' : '저장'}</Button>
          </div>
        </form>
      )}
    </section>
  )
}
