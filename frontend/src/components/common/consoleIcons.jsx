/*
 * 기사 화면(배차 콘솔 모양) 선 아이콘 한 곳 — 작은모양_통일.md 규칙 14
 * - 선 끝은 네모(square), 굵기는 20px = 2.5 · 16px = 3 (그 밖 크기는 20px 기준)
 * - 늘 aria-hidden (뜻은 옆 글자 · aria-label 이 전함)
 * - 공통 부품의 tone="console" (Alert · Dropdown) 도 이 파일을 씀
 * - 빈 화면 그림(EmptyArt 등 일러스트)은 이 규칙 밖
 * name: down · up · right · left · map · phone · warn · check · x · lock · info · search · plus · shield · user · building · flag
 */
const PATH = {
  down: 'M6 9l6 6 6-6',
  up: 'M6 15l6-6 6 6',
  right: 'M9 6l6 6-6 6',
  left: 'M15 6l-6 6 6 6',
  map: 'M3 11l18-8-8 18-2-8z',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2',
  warn: 'M12 3.5L2.5 20h19zM12 10v4M12 16.8v.4',
  check: 'M5 12l4 4 10-10',
  x: 'M6 6l12 12M18 6L6 18',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 018 0v4',
  info: 'M12 3a9 9 0 110 18 9 9 0 010-18zM12 11v5M12 7.8v.4',
  search: 'M11 4a7 7 0 110 14 7 7 0 010-14zM20 20l-3.5-3.5',
  plus: 'M12 5v14M5 12h14',
  shield: 'M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6zM9 12l2 2 4-4',
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0',
  building: 'M4 21V7l8-4 8 4v14M9 21v-5h6v5',
  flag: 'M5 21V4M5 4h11l-2 4 2 4H5',
}

export function Icon({ name, size = 20, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={size <= 16 ? 3 : 2.5} strokeLinecap="square" aria-hidden="true" className={`shrink-0 ${className}`}>
      <path d={PATH[name]} />
    </svg>
  )
}

/** 펼치기 표시: 닫힘 = 아래 화살표, 열림 = 위 화살표 (돌지 않고 바로 바뀜, 규칙 1) */
export function FoldIcon({ open, size = 20, className = '' }) {
  return <Icon name={open ? 'up' : 'down'} size={size} className={className} />
}
