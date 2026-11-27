import { dateTime, num, won } from '../../../utils/format'

/*
 * 지원 확인 판 내용 (요청 찾기 미리보기 · 요청 상세가 같이 씀)
 * off = 운행이 꺼져 있음 → "운행을 켜고 지원할까요?" (확인하면 운행을 켠 뒤 지원)
 * r: 요청 (estimatedFare · distanceKm · pickupAddress · deliveryAddress · pickupAt)
 * car: 맞는 내 차 한 줄 글자 (없으면 줄 없음)
 */
export function applyConfirmOf(r, { off = false, car = null, carLabel = '맞는 내 차', usage = null } = {}) {
  return {
    title: off ? '운행을 켜고 지원할까요?' : '이 공고에 지원할까요?',
    desc: off
      ? '운행 상태가 켜지고 이 공고에 지원돼요. 화주가 지원자를 검토한 뒤 선정 여부가 정해져요.'
      : '화주가 지원자를 검토한 뒤 선정 여부가 정해져요. 검토 중에는 내 지원에서 철회할 수 있어요.',
    rows: [['받는 금액', won(r.estimatedFare)], ['거리', num(r.distanceKm, 'km')], ['출발', r.pickupAddress], ['도착', r.deliveryAddress], ['상차', dateTime(r.pickupAt)],
      ...(usage ? [['이용 방식', usage]] : []), ...(car ? [[carLabel, car]] : [])],
    okLabel: off ? '켜고 지원하기' : '지원하기',
  }
}
