import { useEffect, useRef } from 'react'
import { useReducedMotion } from '../../utils/useReducedMotion'

/*
 * 첫 화면 뒤 배경: 작은 택배 상자들이 천천히 떠다님 (글자 뒤, 옅게).
 * 마우스를 빈 곳에 올려 두면 둘레 상자들이 모여 큰 상자 하나가 됨 → 1초 뒤 그 자리에 "상차" 핀으로 내려앉음.
 * 다른 곳(핀에서 130px 이상)에서 한 번 더 모으면 "하차" 핀 → 두 핀 사이로 길이 그려지고 작은 트럭이 실어 나름 → 배달 완료 → 사라지고 상자들이 가장자리에서 다시 들어옴.
 *   - 모이는 중 마우스가 첫 화면 밖으로 나가면 상자는 다시 흩어짐. 상차 핀만 있고 9초 동안 하차가 없으면 핀은 사라짐
 *   - 단추 · 입력칸 · 링크 위에서는 모이지 않음 (요금 검색을 쓰는 데 방해되지 않게)
 * 마우스가 없는 화면(터치)은 떠다니기만. 움직임 줄이기면 그리지 않음. 화면 밖 · 탭이 안 보이면 멈춤
 * 그림은 canvas 하나 (낭독기에서는 숨김, 누르는 곳 없음)
 */
const GATHER_R = 340
const MERGE_R = 34
const MERGE_MIN = 5
const MERGE_MAX = 10
const LAND_MS = 1000
const PIN_GAP = 130
const INTERACTIVE = 'a,button,input,select,textarea,label,[role="combobox"],[role="listbox"],[role="option"],[role="button"]'
const BOX = [
  { fill: '#ecd2a0', edge: '#c9a266', tape: '#f7e7c4' },
  { fill: '#d5dbfb', edge: '#a5b4fc', tape: '#eef0ff' },
]

const rand = (a, b) => a + Math.random() * (b - a)
const clamp01 = (v) => Math.max(0, Math.min(1, v))
const easeOutBack = (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)
const easeOutBounce = (t) => {
  const n = 7.5625, d = 2.75
  if (t < 1 / d) return n * t * t
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375
  return n * (t -= 2.625 / d) * t + 0.984375
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath()
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r)
  else ctx.rect(x, y, w, h)
}

/** 택배 상자 하나 (가운데 기준). lid = 뚜껑 선 */
function drawBox(ctx, x, y, s, rot, alpha, tone, lid = false) {
  const c = BOX[tone]
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.globalAlpha = alpha
  rr(ctx, -s / 2, -s / 2, s, s, Math.max(2, s * 0.14))
  ctx.fillStyle = c.fill
  ctx.fill()
  ctx.lineWidth = Math.max(1, s * 0.06)
  ctx.strokeStyle = c.edge
  ctx.stroke()
  ctx.fillStyle = c.tape
  ctx.fillRect(-s * 0.09, -s / 2 + 1, s * 0.18, s - 2)
  if (lid) {
    ctx.strokeStyle = c.edge
    ctx.lineWidth = Math.max(1, s * 0.04)
    ctx.beginPath()
    ctx.moveTo(-s / 2 + 2, -s / 2 + s * 0.3)
    ctx.lineTo(s / 2 - 2, -s / 2 + s * 0.3)
    ctx.stroke()
  }
  ctx.restore()
}

/** 상차 · 하차 핀 (물방울 + 글자) + 옆 이름표 */
function drawPin(ctx, x, y, label, color, alpha, drop) {
  const yy = y - 16 * (1 - drop)
  ctx.save()
  ctx.globalAlpha = alpha * 0.25
  ctx.fillStyle = '#0f172a'
  ctx.beginPath()
  ctx.ellipse(x, y + 2, 7 * drop, 2.5 * drop, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = alpha
  ctx.fillStyle = color
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 2.5
  ctx.beginPath()
  ctx.moveTo(x, yy)
  ctx.bezierCurveTo(x - 4, yy - 8, x - 14, yy - 13, x - 14, yy - 24)
  ctx.arc(x, yy - 24, 14, Math.PI, 0)
  ctx.bezierCurveTo(x + 14, yy - 13, x + 4, yy - 8, x, yy)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#fff'
  ctx.font = '800 14px Pretendard, system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label[0], x, yy - 24)
  // 이름표
  ctx.font = '700 14px Pretendard, system-ui, sans-serif'
  const w = ctx.measureText(label).width + 16
  ctx.shadowColor = 'rgba(15,23,42,0.14)'
  ctx.shadowBlur = 10
  ctx.shadowOffsetY = 3
  rr(ctx, x + 20, yy - 36, w, 24, 12)
  ctx.fillStyle = '#fff'
  ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.fillStyle = '#0f172a'
  ctx.textAlign = 'left'
  ctx.fillText(label, x + 28, yy - 24)
  ctx.restore()
}

/** 길 위 작은 트럭 (옆모습, dir = 1 오른쪽 · -1 왼쪽) */
function drawTruck(ctx, x, y, dir, alpha) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(dir, 1)
  ctx.globalAlpha = alpha
  ctx.fillStyle = 'rgba(15,23,42,0.16)'
  ctx.beginPath()
  ctx.ellipse(0, 9, 17, 3, 0, 0, Math.PI * 2)
  ctx.fill()
  rr(ctx, -16, -12, 20, 15, 2.5)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.strokeStyle = '#4338ca'
  ctx.lineWidth = 1.6
  ctx.stroke()
  ctx.fillStyle = '#4338ca'
  ctx.fillRect(-16, -1, 20, 2.5)
  rr(ctx, 5, -7, 11, 10, 2.5)
  ctx.fillStyle = '#4338ca'
  ctx.fill()
  ctx.fillStyle = '#c7d2fe'
  ctx.fillRect(9, -5, 5, 3.5)
  ctx.fillStyle = '#0f172a'
  for (const wx of [-10, 9]) {
    ctx.beginPath()
    ctx.arc(wx, 5, 3.6, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

export default function HeroParcels() {
  const reduce = useReducedMotion()
  const ref = useRef(null)

  useEffect(() => {
    if (reduce) return undefined
    const canvas = ref.current
    const host = canvas?.parentElement
    const ctx = canvas?.getContext('2d')
    if (!canvas || !host || !ctx) return undefined

    let W = 0
    let H = 0
    let dpr = 1
    const resize = () => {
      const r = host.getBoundingClientRect()
      dpr = Math.min(2, window.devicePixelRatio || 1)
      W = r.width
      H = r.height
      canvas.width = Math.round(W * dpr)
      canvas.height = Math.round(H * dpr)
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(host)

    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches
    const spawn = (p, edge) => {
      p.s = rand(9, 15)
      p.rot = rand(0, Math.PI * 2)
      p.vr = rand(-0.35, 0.35)
      const a = rand(0, Math.PI * 2)
      const sp = rand(7, 15)
      p.bx = Math.cos(a) * sp
      p.by = Math.sin(a) * sp
      p.vx = p.bx
      p.vy = p.by
      p.tone = Math.random() < 0.7 ? 0 : 1
      p.held = false
      if (edge) {
        const side = Math.floor(rand(0, 4))
        p.x = side === 0 ? -16 : side === 1 ? W + 16 : rand(0, W)
        p.y = side === 2 ? -16 : side === 3 ? H + 16 : rand(0, H)
        p.a = 0
      } else {
        p.x = rand(0, W)
        p.y = rand(0, H)
        p.a = rand(0.5, 1)
      }
      return p
    }
    const count = W < 768 ? 12 : 34
    const ps = Array.from({ length: count }, () => spawn({}, false))

    const ptr = { x: 0, y: 0, in: false, ok: false }
    let crate = null // { x, y, t0, members }
    let pins = [] // { x, y, t0, label, color }
    let trip = null // { t0 }
    let fade = null // { t0 }
    let lastPin = 0

    const nearPin = (x, y) => pins.some((q) => Math.hypot(q.x - x, q.y - y) < PIN_GAP)
    const onMove = (e) => {
      const r = host.getBoundingClientRect()
      ptr.x = e.clientX - r.left
      ptr.y = e.clientY - r.top
      ptr.in = ptr.x >= 0 && ptr.y >= 0 && ptr.x <= r.width && ptr.y <= r.height
      ptr.ok = fine && ptr.in && !(e.target instanceof Element && e.target.closest(INTERACTIVE))
    }
    const onLeave = () => { ptr.in = false; ptr.ok = false }
    window.addEventListener('pointermove', onMove, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeave)

    const burst = () => {
      crate.members.forEach((p) => {
        p.held = false
        const a = rand(0, Math.PI * 2)
        p.x = crate.x
        p.y = crate.y
        p.vx = Math.cos(a) * rand(80, 160)
        p.vy = Math.sin(a) * rand(80, 160)
      })
      crate = null
    }
    const reset = () => {
      pins = []
      trip = null
      fade = null
      ps.forEach((p) => { if (p.held) spawn(p, true) })
    }

    const route = () => {
      const [a, b] = pins
      const mx = (a.x + b.x) / 2
      const my = (a.y + b.y) / 2
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
      const bend = Math.min(90, len * 0.3)
      // 위로 볼록하게 (법선 중 위쪽)
      let nx = -(b.y - a.y) / len
      let ny = (b.x - a.x) / len
      if (ny > 0) { nx = -nx; ny = -ny }
      const c = { x: mx + nx * bend, y: my + ny * bend }
      return (t) => {
        const s = 1 - t
        return { x: s * s * a.x + 2 * s * t * c.x + t * t * b.x, y: s * s * a.y + 2 * s * t * c.y + t * t * b.y }
      }
    }

    let raf = 0
    let last = performance.now()
    let visible = true
    const frame = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const busy = !!trip || !!fade || pins.length >= 2
      const gather = ptr.ok && !busy && !nearPin(ptr.x, ptr.y)

      // 떠다니는 상자
      for (const p of ps) {
        if (p.held) continue
        if (p.a < 1) p.a = Math.min(1, p.a + dt * 0.7)
        // 모일 때: 마우스 쪽으로 향하는 속도(가까울수록 빠르게 + 살짝 소용돌이)로 서서히 맞춤 / 아니면 원래 떠다니던 속도로 돌아감
        let tx = p.bx
        let ty = p.by
        let k = 0.9
        if (gather) {
          const dx = ptr.x - p.x
          const dy = ptr.y - p.y
          const d = Math.hypot(dx, dy) || 1
          if (d < GATHER_R) {
            const near = 1 - d / GATHER_R
            const sp = 90 + 150 * near
            tx = (dx / d) * sp + (-dy / d) * 40 * near
            ty = (dy / d) * sp + (dx / d) * 40 * near
            k = 3
          }
        }
        p.vx += (tx - p.vx) * Math.min(1, dt * k)
        p.vy += (ty - p.vy) * Math.min(1, dt * k)
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.rot += p.vr * dt
        if (p.x < -24) p.x = W + 20
        else if (p.x > W + 24) p.x = -20
        if (p.y < -24) p.y = H + 20
        else if (p.y > H + 24) p.y = -20
      }

      // 모이기 → 큰 상자
      if (!crate && gather) {
        const near = ps.filter((p) => !p.held && Math.hypot(p.x - ptr.x, p.y - ptr.y) < MERGE_R)
        if (near.length >= MERGE_MIN) {
          near.slice(0, MERGE_MAX).forEach((p) => { p.held = true })
          crate = { x: ptr.x, y: ptr.y, t0: now, members: near.slice(0, MERGE_MAX) }
        }
      }
      if (crate) {
        if (!ptr.in) burst()
        else {
          if (gather) {
            crate.x += (ptr.x - crate.x) * Math.min(1, dt * 8)
            crate.y += (ptr.y - crate.y) * Math.min(1, dt * 8)
          }
          if (crate.members.length < MERGE_MAX) {
            ps.forEach((p) => {
              if (!p.held && crate.members.length < MERGE_MAX && Math.hypot(p.x - crate.x, p.y - crate.y) < MERGE_R) { p.held = true; crate.members.push(p) }
            })
          }
          if (now - crate.t0 >= LAND_MS) {
            const first = pins.length === 0
            pins.push({ x: crate.x, y: crate.y + 14, t0: now, label: first ? '상차' : '하차', color: first ? '#2563eb' : '#7c3aed' })
            crate = null
            lastPin = now
            if (pins.length === 2) trip = { t0: now + 350 }
          }
        }
      }
      if (pins.length === 1 && !crate && now - lastPin > 9000 && !fade) fade = { t0: now }

      // 그리기
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, W, H)
      for (const p of ps) if (!p.held) drawBox(ctx, p.x, p.y, p.s, p.rot, p.a * 0.5, p.tone)

      const fa = fade ? 1 - clamp01((now - fade.t0) / 700) : 1
      if (fade && fa <= 0) reset()

      // 길 + 트럭
      let doneAt = null
      if (trip && pins.length === 2) {
        const at = route()
        const tt = now - trip.t0
        const draw = clamp01(tt / 700)
        const drive = easeInOut(clamp01((tt - 700) / 2400))
        ctx.save()
        ctx.globalAlpha = 0.9 * fa
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        ctx.setLineDash([2, 8])
        ctx.strokeStyle = '#94a3b8'
        ctx.lineWidth = 3
        ctx.beginPath()
        for (let i = 0; i <= 48 * draw; i += 1) { const q = at(i / 48); if (i === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y) }
        ctx.stroke()
        ctx.setLineDash([])
        if (drive > 0) {
          ctx.strokeStyle = '#4338ca'
          ctx.lineWidth = 4
          ctx.beginPath()
          for (let i = 0; i <= Math.ceil(48 * drive); i += 1) { const q = at(Math.min(drive, i / 48)); if (i === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y) }
          ctx.stroke()
        }
        ctx.restore()
        if (tt > 700 && drive < 1) {
          const q = at(drive)
          const q2 = at(Math.min(1, drive + 0.02))
          drawTruck(ctx, q.x, q.y - 8, q2.x >= q.x ? 1 : -1, fa)
        }
        if (drive >= 1) {
          doneAt = tt - 3100
          if (!fade && doneAt > 1500) fade = { t0: now }
        }
      }

      pins.forEach((q) => drawPin(ctx, q.x, q.y, q.label, q.color, fa, easeOutBounce(clamp01((now - q.t0) / 450))))

      // 배달 완료 표시
      if (doneAt != null && pins[1]) {
        const k = easeOutBack(clamp01(doneAt / 320))
        const { x, y } = pins[1]
        ctx.save()
        ctx.globalAlpha = fa
        ctx.translate(x, y - 24 - 16)
        ctx.scale(k, k)
        ctx.fillStyle = '#16a34a'
        ctx.strokeStyle = '#fff'
        ctx.lineWidth = 2.5
        ctx.beginPath()
        ctx.arc(0, 0, 15, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
        ctx.lineWidth = 3
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        ctx.beginPath()
        ctx.moveTo(-6, 0.5)
        ctx.lineTo(-1.5, 5)
        ctx.lineTo(6.5, -4)
        ctx.stroke()
        ctx.restore()
      }

      // 모인 큰 상자 + 내려앉기까지 남은 시간 고리
      if (crate) {
        const age = now - crate.t0
        const k = easeOutBack(clamp01(age / 320))
        const s = (24 + crate.members.length * 1.6) * k
        ctx.save()
        ctx.globalAlpha = 0.22
        ctx.fillStyle = '#0f172a'
        ctx.beginPath()
        ctx.ellipse(crate.x, crate.y + s / 2 + 5, s * 0.45, 3.5, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.globalAlpha = 0.9
        ctx.strokeStyle = '#4338ca'
        ctx.lineWidth = 2.5
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.arc(crate.x, crate.y, s * 0.82, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp01(age / LAND_MS))
        ctx.stroke()
        ctx.restore()
        drawBox(ctx, crate.x, crate.y, s, Math.sin(age / 90) * 0.04, 1, 0, true)
      }

      if (visible && !document.hidden) raf = requestAnimationFrame(frame)
      else raf = 0
    }
    const start = () => {
      if (raf || !visible || document.hidden) return
      last = performance.now()
      raf = requestAnimationFrame(frame)
    }
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; start() })
    io.observe(host)
    const onVis = () => start()
    document.addEventListener('visibilitychange', onVis)
    start()

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      window.removeEventListener('pointermove', onMove)
      document.documentElement.removeEventListener('pointerleave', onLeave)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [reduce])

  if (reduce) return null
  // 감싸는 칸만 잘라 냄 (섹션 자체에 overflow-hidden 을 주면 요금 검색 펼침 목록이 잘림)
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <canvas ref={ref} className="absolute inset-0 h-full w-full" />
    </div>
  )
}
