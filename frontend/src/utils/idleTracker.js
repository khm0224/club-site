// 화면이 "한참 입력이 없었는지"를 잰다 (로그인 시간 연장 판단용).
// 서버가 요청 시각만 보면 알림 · 자동 새로고침 같은 백그라운드 요청 때문에 사용자가 없는 것을 알 수 없어서,
// 사람이 직접 한 입력(마우스 · 키보드 · 터치 · 스크롤 · 탭 다시 보기)만 "사용"으로 친다.
// 1시간 동안 입력이 없으면 요청에 X-Client-Idle: 1 을 달아 보내고, 서버는 그 요청으로는 로그인 시간을 연장하지 않는다.
export const IDLE_MS = 60 * 60 * 1000
export const IDLE_HEADER = 'X-Client-Idle'

// now 를 바꿔 끼울 수 있게 (시간이 흐르는 것을 기다리지 않고 시험하려고)
export function createIdleTracker(now = () => Date.now(), idleMs = IDLE_MS) {
  let last = now()
  return {
    touch() { last = now() },
    isIdle() { return now() - last >= idleMs },
    idleMs() { return now() - last },
  }
}

export const idleTracker = createIdleTracker()

const EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'scroll', 'touchstart']

// 브라우저에서 한 번만 켠다. 이벤트마다 시각 하나만 갈아 끼우므로 가볍다
let started = false
export function startIdleTracking(target = typeof window === 'undefined' ? null : window, tracker = idleTracker) {
  if (started || !target) return
  started = true
  const touch = () => tracker.touch()
  EVENTS.forEach((e) => target.addEventListener(e, touch, { passive: true, capture: true }))
  // 오래 숨어 있던 탭을 다시 열면 그 순간은 쓰는 것으로 본다
  target.document?.addEventListener('visibilitychange', () => { if (target.document.visibilityState === 'visible') touch() })
  target.addEventListener('focus', touch)
}
