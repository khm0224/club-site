import { TONE } from './tripStyle'

/** 상태 네모: 30px · 2px 테두리(글자색) · 흰 바탕 · 15px 900. tone = wait · go · done · off · bad */
export default function StatusBox({ tone = 'off', children }) {
  return (
    <span className={`inline-flex h-[30px] shrink-0 items-center whitespace-nowrap rounded-none border-2 border-current bg-white px-2.5 text-[15px] font-black leading-5 ${TONE[tone] ?? TONE.off}`}>
      {children}
    </span>
  )
}
