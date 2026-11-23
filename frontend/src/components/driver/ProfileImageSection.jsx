import { useRef, useState } from 'react'
import { errorMessage } from '../../api/axios'
import { deleteProfileImage, PROFILE_IMAGE_MAX_BYTES, PROFILE_IMAGE_TYPES, uploadProfileImage } from '../../api/profileImageApi'
import DriverAvatar from '../common/DriverAvatar'
import { Alert, Button } from '../common/ui'

/*
 * 기사 정보 탭의 프로필 사진 (3차 A1, 임시 화면 → 나중에 C 가 다듬음)
 * [사진 올리기 · 바꾸기] → 파일 고르면 바로 올림. [사진 지우기] 는 사진이 있을 때만
 * 화면에서 먼저 형식 · 10MB 를 확인 (서버도 같은 규칙으로 다시 확인 → 서버 문구가 오면 그대로 보여 줌)
 * onChanged(url) = 새 사진 주소 (지우면 null) → 부모가 내 정보를 바꿈
 * tone="console"(기사 차량 · 내 정보): 모양만 — neutral 괘선 · 제목 17px 800 · 버튼 48px 네모 · 오류 줄. 동작 · 문구는 같음, 기본은 그대로
 */
export default function ProfileImageSection({ name, url, onChanged, pad = 'px-6', tone }) {
  const con = tone === 'console'
  const [busy, setBusy] = useState(null) // 'upload' | 'delete'
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const inputRef = useRef(null)

  const onPick = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = '' // 같은 파일을 다시 골라도 onChange 가 오게
    if (!file || busy) return
    setError('')
    setStatus('')
    if (!PROFILE_IMAGE_TYPES.includes(file.type)) return setError('JPG 또는 PNG 사진만 올릴 수 있습니다.')
    if (file.size > PROFILE_IMAGE_MAX_BYTES) return setError('사진은 10MB 이하로 올려 주세요.')
    setBusy('upload')
    try {
      const res = await uploadProfileImage(file)
      onChanged(res.data?.profileImageUrl ?? null)
      setStatus('프로필 사진을 저장했어요.')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const onDelete = async () => {
    if (busy) return
    setError('')
    setStatus('')
    setBusy('delete')
    try {
      await deleteProfileImage()
      onChanged(null)
      setStatus('프로필 사진을 지웠어요.')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <section aria-labelledby="profile-image-title" className={con ? 'border-b border-neutral-300' : 'border-b border-slate-100'}>
      <div className={`flex flex-wrap items-center gap-4 py-4 ${pad}`}>
        <DriverAvatar url={url} name={name} size="lg" tone={tone} />
        <div className="min-w-0 flex-1">
          <h2 id="profile-image-title" className={con ? 'text-[17px] font-extrabold leading-6 text-neutral-900' : 'text-[15px] font-semibold text-slate-900'}>프로필 사진</h2>
          <p className={con ? 'mt-0.5 text-[16px] font-semibold leading-6 text-neutral-600' : 'text-[14px] text-slate-500'}>화주가 지원자 목록과 배차 정보에서 봐요. JPG · PNG, 10MB 이하</p>
        </div>
        <div className={con ? 'flex w-full gap-2 sm:w-auto max-sm:[&>button]:flex-1' : 'flex gap-2'}>
          <input ref={inputRef} type="file" accept="image/jpeg,image/png" className="sr-only" tabIndex={-1}
            aria-hidden="true" onChange={onPick} />
          <Button tone={tone} variant="outline" busy={busy === 'upload'} disabled={busy === 'delete'} onClick={() => inputRef.current?.click()}>
            {busy === 'upload' ? '올리는 중…' : url ? '사진 바꾸기' : '사진 올리기'}
          </Button>
          {url && (
            <Button tone={tone} variant="outline" busy={busy === 'delete'} disabled={busy === 'upload'} onClick={onDelete}>
              {busy === 'delete' ? '지우는 중…' : '사진 지우기'}
            </Button>
          )}
        </div>
      </div>
      {error && <div className={`pb-4 ${pad}`}><Alert live tone={tone} className="mb-0">{error}</Alert></div>}
      <p role="status" className="sr-only">{status}</p>
    </section>
  )
}
