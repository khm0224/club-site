import { useState } from 'react'
import { profileImageSrc } from '../../api/profileImageApi'

/*
 * 기사 동그라미 사진 (3차 A1, 임시 화면 → 나중에 C 가 다듬음)
 * - 사진이 없거나 못 불러오면(지워짐 · 로그인 만료) 이름 첫 글자
 * - 장식용이라 aria-hidden: 옆에 이름이 늘 같이 나옴
 * size: 'sm' 28px · 'md' 44px · 'lg' 80px · 'office' 48px (화주 요청 상세 기사 칸)
 * tone="console"(기사 화면): 동그라미는 그대로(규칙 3 예외), 이름 글자 칸 neutral-100 · neutral-900 · 테두리 1px neutral-900. 기본은 그대로
 */
const SIZE = {
  sm: 'h-7 w-7 text-[13px]',
  md: 'h-11 w-11 text-[17px]',
  lg: 'h-20 w-20 text-[28px]',
  office: 'h-12 w-12 text-[18px]',
}

export default function DriverAvatar({ url, name, size = 'md', className = '', tone }) {
  const con = tone === 'console'
  const src = profileImageSrc(url)
  const [failedSrc, setFailedSrc] = useState(null) // 실패한 주소를 기억 → 주소가 바뀌면 다시 시도
  const box = `${SIZE[size] ?? SIZE.md} shrink-0 rounded-full ${className}`
  if (src && failedSrc !== src) {
    return (
      <img src={src} alt="" aria-hidden="true" loading="lazy" decoding="async" onError={() => setFailedSrc(src)}
        className={`${box} object-cover ${con ? 'bg-neutral-100 ring-1 ring-neutral-900' : 'bg-slate-100 ring-1 ring-slate-200'}`} />
    )
  }
  return (
    <span className={`${box} grid place-items-center ${con ? 'bg-neutral-100 font-black text-neutral-900 ring-1 ring-neutral-900' : 'bg-indigo-50 font-bold text-indigo-700'}`} aria-hidden="true">
      {name?.slice(0, 1) ?? ''}
    </span>
  )
}
