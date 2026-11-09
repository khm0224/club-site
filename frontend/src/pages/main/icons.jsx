// 메인에서 쓰는 작은 아이콘
const ico = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }

export const IconCheckTiny = () => <svg {...ico} width={13} height={13} strokeWidth={3}><path d="M5 12l4 4 10-10" /></svg>

export const IconCheckSmall = () => <svg {...ico} width={20} height={20}><path d="M5 12l4 4 10-10" /></svg>

export const IconAlert = () => <svg {...ico} width={18} height={18}><circle cx="12" cy="12" r="9" /><path d="M12 7v6M12 16.5h.01" /></svg>
