/*
 * 화물잇다 컨셉 보드 화물차 이미지 (public/trucks/*.webp, 배경 투명)
 * 3/4 앞모습은 모두 왼쪽(운전석)이 앞, 옆모습(side-*)도 왼쪽을 봄
 * w · h = 원본 픽셀 (img width/height 로 넣어서 불러오는 동안 자리 흔들림 없게)
 * rig (차고 연출용, 사진 안 위치를 % 로): rims = 휠(따로 잘라 둔 원형 휠 사진을 그 자리에서 돌림, sx = 가로/세로 비율)
 *   lights = 전조등 위치, exhaust = 배기구(뒤쪽 아래)
 */
export const TRUCK_IMG = {
  CARGO: { src: '/trucks/cargo.webp', w: 512, h: 245 },
  WING_BODY: {
    src: '/trucks/wing.webp', w: 520, h: 266,
    rig: {
      rims: [{ src: '/trucks/wing-rim1.webp', x: 32.31, y: 80.08, w: 5.19, h: 13.91, sx: 0.73 }, { src: '/trucks/wing-rim2.webp', x: 71.35, y: 80.08, w: 3.65, h: 11.28, sx: 0.633 }],
      lights: [{ x: 20.4, y: 68.5 }, { x: 2.2, y: 69.5 }],
      exhaust: { x: 84, y: 81 },
    },
  },
  REFRIGERATED: {
    src: '/trucks/cold.webp', w: 439, h: 254,
    rig: {
      rims: [{ src: '/trucks/cold-rim1.webp', x: 40.32, y: 77.56, w: 6.38, h: 16.14, sx: 0.683 }, { src: '/trucks/cold-rim2.webp', x: 81.32, y: 76.38, w: 4.78, h: 12.99, sx: 0.636 }],
      lights: [{ x: 25.5, y: 63.5 }, { x: 2.6, y: 65 }],
      exhaust: { x: 93, y: 79 },
    },
  },
}
export const TRUCK_HERO = {
  src: '/trucks/cargo-hero.webp', w: 1093, h: 453,
  rig: {
    rims: [{ src: '/trucks/cargo-hero-rim1.webp', x: 37.6, y: 72.63, w: 6.22, h: 20.75, sx: 0.723 }, { src: '/trucks/cargo-hero-rim2.webp', x: 81.06, y: 70.86, w: 5.12, h: 18.54, sx: 0.667 }],
    lights: [{ x: 24.2, y: 57 }, { x: 2.4, y: 58.5 }],
    exhaust: { x: 90, y: 81 },
  },
}
// 옆모습은 지도 위 화물차(TrackPreview)에서 윙바디만 씀
export const TRUCK_SIDE = {
  WING_BODY: { src: '/trucks/side-wing.webp', w: 187, h: 94 },
}
// ver18 차종 5개: 탑차는 윙바디 그림(닫힌 상자), 냉동탑차는 냉장탑차 그림을 같이 씀 (전용 그림은 나중에)
TRUCK_IMG.BOX = TRUCK_IMG.WING_BODY
TRUCK_IMG.FREEZER = TRUCK_IMG.REFRIGERATED
export const truckImg = (type) => TRUCK_IMG[type] ?? TRUCK_IMG.CARGO

// 오른쪽을 보는 탑차 (냉장탑차 사진의 냉동기를 덮고 좌우로 뒤집은 것, 글자 · 로고는 원래 방향으로 다시 붙임). 메인 진행 상황 첫 연출에서 왼쪽 → 오른쪽으로 달림
// rig 는 냉장탑차 rig 를 좌우로 옮긴 값 (휠 그림도 뒤집어 씀: flip)
export const BOX_RIGHT = {
  src: '/trucks/box-right.webp', w: 439, h: 254,
  rig: {
    rims: [
      { src: '/trucks/cold-rim1.webp', x: 53.3, y: 77.56, w: 6.38, h: 16.14, sx: 0.683, flip: true },
      { src: '/trucks/cold-rim2.webp', x: 13.9, y: 76.38, w: 4.78, h: 12.99, sx: 0.636, flip: true },
    ],
    lights: [{ x: 74.5, y: 63.5 }, { x: 97.4, y: 65 }],
    exhaust: { x: 3, y: 79 },
  },
}
