/*
 * 화물잇다 컨셉 보드 화물차 이미지 (public/trucks/*.webp, 배경 투명)
 * 3/4 앞모습은 모두 왼쪽(운전석)이 앞, 옆모습(side-*)도 왼쪽을 봄
 * w · h = 원본 픽셀 (img width/height 로 넣어서 불러오는 동안 자리 흔들림 없게)
 */
export const TRUCK_IMG = {
  CARGO: { src: '/trucks/cargo.webp', w: 512, h: 245 },
  WING: { src: '/trucks/wing.webp', w: 520, h: 266 },
  REFRIGERATED: { src: '/trucks/cold.webp', w: 439, h: 254 },
}
export const TRUCK_HERO = { src: '/trucks/cargo-hero.webp', w: 1093, h: 453 }
export const TRUCK_SIDE = {
  CARGO: { src: '/trucks/side-cargo.webp', w: 183, h: 75 },
  WING: { src: '/trucks/side-wing.webp', w: 187, h: 94 },
  REFRIGERATED: { src: '/trucks/side-cold.webp', w: 192, h: 90 },
}
export const TRUCK_PIN = { src: '/trucks/pin.webp', w: 117, h: 147 }
export const truckImg = (type) => TRUCK_IMG[type] ?? TRUCK_IMG.CARGO
