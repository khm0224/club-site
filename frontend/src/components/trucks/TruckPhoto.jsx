import { truckImg } from './truckImages'

/**
 * 컨셉 보드 화물차 사진 + 바닥 그림자 (장식용이라 alt 비움)
 * type: CARGO | BOX | WING_BODY | REFRIGERATED | FREEZER, img: 직접 고른 이미지({ src, w, h })가 있으면 그걸 씀
 * eager: 첫 화면에 바로 보이는 곳이면 true (나머지는 화면에 가까워지면 불러옴)
 */
export default function TruckPhoto({ type, img, className = '', imgClassName = '', shadow = true, eager = false }) {
  const t = img ?? truckImg(type)
  return (
    <span className={`relative block ${className}`}>
      {shadow && <span className="absolute inset-x-[8%] bottom-[1%] h-[9%] rounded-[50%] bg-slate-900/20 blur-[6px]" aria-hidden="true" />}
      <img
        src={t.src}
        width={t.w}
        height={t.h}
        alt=""
        draggable="false"
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        className={`relative block h-auto w-full select-none ${imgClassName}`}
      />
    </span>
  )
}
