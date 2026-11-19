import { FOCUS } from '../../../components/common/ui'
import { dayTime } from '../open-list/requestText'
import { WORK, mapUrl, workLine } from './plan'

/*
 * ▾ 경로 안: 지점마다 옅은 회색 상자 하나 (상차 blue-700 · 경유 n neutral-900 · 하차 red-700)
 * 시각 · 지역(19px 900) · 전체 주소 + 상세 주소 · 지점 메모 · "내리기: … · 싣기: …" · [길찾기] 48px
 * 휴대폰(640px 미만)은 [길찾기]가 아래 줄 폭 전체
 */
const TONE = { up: 'text-blue-700', mid: 'text-neutral-900', down: 'text-red-700', back: 'text-blue-700' }

export default function StopList({ points, items }) {
  return (
    <ol className="space-y-2 tabular-nums">
      {points.map((p) => {
        const work = workLine(p, items)
        const when = [p.at ? dayTime(p.at) : p.key === 'delivery' && p.timeLabel === '하차 기한' ? '기한 없음' : null, p.stopType ? WORK[p.stopType] ?? p.stopType : null].filter(Boolean).join(' · ')
        const address = [p.address, p.detailAddress].filter(Boolean).join(' · ')
        return (
          <li key={p.key} className="grid grid-cols-[52px_minmax(0,1fr)] items-start gap-3 rounded-none border border-neutral-300 bg-neutral-100 p-3 sm:grid-cols-[64px_minmax(0,1fr)_auto] sm:px-4 sm:py-3.5">
            <p className={`text-[18px] font-black leading-[26px] ${TONE[p.kind]}`}>{p.label}</p>
            <div className="min-w-0">
              {when && <p className="text-[17px] font-extrabold leading-6 text-neutral-900"><span className="sr-only">{p.timeLabel} </span>{when}</p>}
              <p className="text-[19px] font-black leading-[26px] text-neutral-900">{p.place}</p>
              <p className="break-words text-[16px] font-bold leading-6 text-neutral-700">{address || '—'}</p>
              {p.memo && <p className="mt-1 whitespace-pre-wrap text-[16px] font-bold leading-6 text-neutral-700">{p.memo}</p>}
              {work && <p className="mt-1 text-[15px] font-extrabold leading-[22px] text-neutral-800">{work}</p>}
            </div>
            {p.address && (
              <div className="col-span-2 sm:col-span-1">
                <a
                  href={mapUrl(p.address)}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`${p.address} 길찾기 (카카오맵, 새 창)`}
                  className={`inline-grid h-12 w-full min-w-24 place-items-center whitespace-nowrap rounded-none border-2 border-neutral-900 bg-white px-4 text-[16px] font-extrabold text-neutral-900 hover:bg-neutral-50 sm:w-auto ${FOCUS}`}
                >
                  길찾기
                </a>
              </div>
            )}
          </li>
        )
      })}
    </ol>
  )
}
