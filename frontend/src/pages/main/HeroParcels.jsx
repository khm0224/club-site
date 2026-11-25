import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from '../../utils/useReducedMotion'
import { useDesktop } from './shared'

/*
 * 첫 화면 뒤 배경: 작은 택배 상자들이 천천히 떠다님 (글자 뒤, 옅게).
 * 마우스를 빈 곳에 올려 두면 둘레 상자들이 모여 큰 상자 하나가 됨 → 1초 뒤 그 자리에 "상차" 핀으로 내려앉음.
 * 다른 곳(핀에서 130px 이상)에서 한 번 더 모으면 "하차" 핀 → 두 핀 사이로 길이 그려지고 작은 트럭이 실어 나름 → 배달 완료 → 사라지고 상자들이 가장자리에서 다시 들어옴.
 *   - 모이는 중 마우스가 첫 화면 밖으로 나가면 상자는 다시 흩어짐. 상차 핀만 있고 9초 동안 하차가 없으면 핀은 사라짐
 *   - 단추 · 입력칸 · 링크 위에서는 모이지 않음 (요금 검색을 쓰는 데 방해되지 않게)
 * 마우스가 없는 화면(터치)은 떠다니기만. 움직임 줄이기면 그리지 않음. 화면 밖 · 탭이 안 보이면 멈춤
 * 처음 온 사람에게만 오른쪽 아래 작은 안내 한 줄 (1.5초 뒤 나타나 5초 보이고 사라짐, 한 번 모아 보면 다시 안 띄움 — localStorage hp-hint)
 * 크기 · 진하기는 배경 장식 수준 (8~14px · 옅게, 26개) — 글과 요금 검색이 주인공
 * 그림은 canvas 하나 (낭독기에서는 숨김, 누르는 곳 없음)
 */
const GATHER_R = 340
const MERGE_R = 28
const MERGE_MIN = 5
const MERGE_MAX = 10
const LAND_MS = 1000
const PIN_GAP = 130
const INTERACTIVE = 'a,button,input,select,textarea,label,[role="combobox"],[role="listbox"],[role="option"],[role="button"]'
// 상자 색: 골판지 두 가지 (진한 크라프트 · 밝은 크라프트). 윗면이 가장 밝고 왼쪽 면이 가장 어두움
const BOX = [
  { top: '#ecc995', left: '#c18f52', right: '#d6a868', edge: 'rgba(110,70,25,0.35)', tape: 'rgba(246,226,186,0.92)', tapeEdge: 'rgba(160,115,60,0.35)' },
  { top: '#f3dcb3', left: '#cfa46d', right: '#e2bd88', edge: 'rgba(120,80,35,0.3)', tape: 'rgba(250,236,208,0.95)', tapeEdge: 'rgba(170,125,70,0.3)' },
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
const poly = (ctx, pts) => {
  ctx.beginPath()
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  ctx.closePath()
}

/**
 * 비스듬히 위에서 본 택배 상자 (등각 투영: 윗면 마름모 + 왼쪽 · 오른쪽 면). s = 폭, 가운데 기준, 높이는 폭과 비슷한 납작한 상자
 * 윗면 가운데 날개 이음새를 따라 테이프가 오른쪽 면으로 조금 내려오고, 큰 상자는 오른쪽 면에 송장 스티커
 * shadow = 바닥 그림자 진하기 (떠다니는 상자는 옅게)
 */
function drawBox(ctx, x, y, s, rot, alpha, tone, shadow = 0.1) {
  const c = BOX[tone]
  const w = s / 2
  const t = s * 0.29 // 윗면 마름모 반높이 (등각 30°)
  const d = s * 0.52 // 옆면 높이
  const T = [0, -d / 2 - t], R = [w, -d / 2], C = [0, -d / 2 + t], L = [-w, -d / 2]
  const RB = [w, d / 2], CB = [0, d / 2 + t], LB = [-w, d / 2]
  const lerp = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.globalAlpha = alpha
  if (shadow > 0) {
    const g = ctx.createRadialGradient(0, CB[1] - t * 0.6, 0, 0, CB[1] - t * 0.6, s * 0.7)
    g.addColorStop(0, `rgba(15,23,42,${shadow})`)
    g.addColorStop(1, 'rgba(15,23,42,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.ellipse(0, CB[1] - t * 0.6, s * 0.72, t * 1.1, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.lineJoin = 'round'
  ctx.lineWidth = Math.max(0.7, s * 0.03)
  ctx.strokeStyle = c.edge
  // 왼쪽 면 (그늘)
  poly(ctx, [L, C, CB, LB]); ctx.fillStyle = c.left; ctx.fill(); ctx.stroke()
  // 오른쪽 면 (위가 조금 밝게)
  const rg = ctx.createLinearGradient(0, R[1], 0, RB[1])
  rg.addColorStop(0, c.right)
  rg.addColorStop(1, c.left)
  poly(ctx, [C, R, RB, CB]); ctx.fillStyle = rg; ctx.fill(); ctx.stroke()
  // 윗면 (빛 받는 면)
  poly(ctx, [T, R, C, L]); ctx.fillStyle = c.top; ctx.fill(); ctx.stroke()
  // 테이프: 윗면 날개 이음새(왼쪽 위 변 가운데 → 오른쪽 아래 변 가운데) + 오른쪽 면으로 내려옴
  const m1 = lerp(L, T, 0.5)
  const m2 = lerp(C, R, 0.5)
  const v = [(T[0] - L[0]) * 0.09, (T[1] - L[1]) * 0.09]
  ctx.fillStyle = c.tape
  ctx.strokeStyle = c.tapeEdge
  ctx.lineWidth = Math.max(0.5, s * 0.018)
  poly(ctx, [[m1[0] - v[0], m1[1] - v[1]], [m1[0] + v[0], m1[1] + v[1]], [m2[0] + v[0], m2[1] + v[1]], [m2[0] - v[0], m2[1] - v[1]]]); ctx.fill(); ctx.stroke()
  poly(ctx, [[m2[0] - v[0], m2[1] - v[1]], [m2[0] + v[0], m2[1] + v[1]], [m2[0] + v[0], m2[1] + v[1] + d * 0.38], [m2[0] - v[0], m2[1] - v[1] + d * 0.38]]); ctx.fill(); ctx.stroke()
  // 윗면 앞 모서리 빛 (얇은 밝은 선)
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'
  ctx.lineWidth = Math.max(0.6, s * 0.025)
  ctx.beginPath(); ctx.moveTo(L[0] + 1, L[1]); ctx.lineTo(C[0], C[1] - 0.5); ctx.lineTo(R[0] - 1, R[1]); ctx.stroke()
  // 송장 스티커 (큰 상자만, 왼쪽 면에 면 기울기대로)
  if (s >= 20) {
    const o = lerp(L, C, 0.2)
    const ux = (C[0] - L[0]) * 0.46, uy = (C[1] - L[1]) * 0.46
    const vy = d * 0.42
    const a0 = [o[0], o[1] + d * 0.24]
    poly(ctx, [a0, [a0[0] + ux, a0[1] + uy], [a0[0] + ux, a0[1] + uy + vy], [a0[0], a0[1] + vy]])
    ctx.fillStyle = 'rgba(255,255,255,0.95)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(51,65,85,0.6)'
    ctx.lineWidth = Math.max(0.5, s * 0.02)
    for (let i = 1; i <= 3; i += 1) {
      const f = i / 4.3
      const k = i === 3 ? 0.5 : 0.82
      ctx.beginPath()
      ctx.moveTo(a0[0] + ux * 0.14, a0[1] + uy * 0.14 + vy * f)
      ctx.lineTo(a0[0] + ux * k, a0[1] + uy * k + vy * f)
      ctx.stroke()
    }
  }
  ctx.restore()
}

/** 상차 · 하차 핀: 색 그러데이션 물방울 + 흰 속 원 + 글자, 옆에 흰 이름표 */
function drawPin(ctx, x, y, label, color, alpha, drop) {
  const yy = y - 18 * (1 - drop)
  ctx.save()
  // 바닥 그림자 + 땅에 닿는 점
  const sg = ctx.createRadialGradient(x, y + 1, 0, x, y + 1, 12)
  sg.addColorStop(0, `rgba(15,23,42,${0.28 * alpha * drop})`)
  sg.addColorStop(1, 'rgba(15,23,42,0)')
  ctx.fillStyle = sg
  ctx.beginPath()
  ctx.ellipse(x, y + 1, 12, 4, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = alpha
  const g = ctx.createLinearGradient(x, yy - 40, x, yy)
  g.addColorStop(0, color[0])
  g.addColorStop(1, color[1])
  ctx.shadowColor = 'rgba(15,23,42,0.22)'
  ctx.shadowBlur = 8
  ctx.shadowOffsetY = 3
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.moveTo(x, yy)
  ctx.bezierCurveTo(x - 3, yy - 7, x - 15, yy - 14, x - 15, yy - 26)
  ctx.arc(x, yy - 26, 15, Math.PI, 0)
  ctx.bezierCurveTo(x + 15, yy - 14, x + 3, yy - 7, x, yy)
  ctx.closePath()
  ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  ctx.arc(x, yy - 26, 9.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = color[1]
  ctx.font = '800 12px Pretendard, system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label[0], x, yy - 25.5)
  // 이름표
  ctx.font = '700 14px Pretendard, system-ui, sans-serif'
  const w = ctx.measureText(label).width + 30
  ctx.shadowColor = 'rgba(15,23,42,0.12)'
  ctx.shadowBlur = 12
  ctx.shadowOffsetY = 4
  rr(ctx, x + 21, yy - 39, w, 26, 13)
  ctx.fillStyle = '#fff'
  ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.strokeStyle = 'rgba(15,23,42,0.08)'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.fillStyle = color[1]
  ctx.beginPath()
  ctx.arc(x + 32, yy - 26, 3.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#0f172a'
  ctx.textAlign = 'left'
  ctx.fillText(label, x + 41, yy - 25.5)
  ctx.restore()
}

/** 길 위 화물차 (옆모습, 흰 짐칸 + 남색 줄 · 남색 운전석). dir = 1 오른쪽 · -1 왼쪽, 가운데 아래 기준 */
function drawTruck(ctx, x, y, dir, alpha, bob) {
  ctx.save()
  ctx.translate(x, y)
  ctx.globalAlpha = alpha
  const sg = ctx.createRadialGradient(0, 2, 0, 0, 2, 26)
  sg.addColorStop(0, 'rgba(15,23,42,0.22)')
  sg.addColorStop(1, 'rgba(15,23,42,0)')
  ctx.fillStyle = sg
  ctx.beginPath()
  ctx.ellipse(0, 2, 26, 4.5, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.scale(dir, 1)
  ctx.translate(0, bob)
  // 짐칸
  const bg = ctx.createLinearGradient(0, -26, 0, -6)
  bg.addColorStop(0, '#ffffff')
  bg.addColorStop(1, '#e6e9f3')
  rr(ctx, -24, -27, 30, 21, 2.5)
  ctx.fillStyle = bg
  ctx.fill()
  ctx.strokeStyle = 'rgba(30,41,59,0.28)'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.fillStyle = '#4338ca'
  ctx.fillRect(-24, -13, 30, 2.6)
  ctx.fillStyle = '#c7d2fe'
  ctx.fillRect(-24, -10.4, 30, 1.2)
  // 운전석
  const cg = ctx.createLinearGradient(0, -22, 0, -6)
  cg.addColorStop(0, '#4f46e5')
  cg.addColorStop(1, '#3730a3')
  ctx.fillStyle = cg
  ctx.beginPath()
  ctx.moveTo(7, -6)
  ctx.lineTo(7, -20)
  ctx.quadraticCurveTo(7, -22, 9, -22)
  ctx.lineTo(16, -22)
  ctx.quadraticCurveTo(18.5, -22, 19.5, -19)
  ctx.lineTo(22.5, -12)
  ctx.lineTo(22.5, -6)
  ctx.closePath()
  ctx.fill()
  const wg = ctx.createLinearGradient(10, -20, 20, -13)
  wg.addColorStop(0, '#e0e7ff')
  wg.addColorStop(1, '#a5b4fc')
  ctx.fillStyle = wg
  ctx.beginPath()
  ctx.moveTo(10, -14)
  ctx.lineTo(10, -19.5)
  ctx.lineTo(16.5, -19.5)
  ctx.lineTo(19.5, -14)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#fde68a'
  ctx.fillRect(21, -9, 1.6, 2)
  // 차대 · 바퀴
  ctx.fillStyle = '#1e293b'
  ctx.fillRect(-24, -6.5, 47, 2.2)
  for (const wx of [-15, -8, 15]) {
    ctx.fillStyle = '#0f172a'
    ctx.beginPath()
    ctx.arc(wx, -3.2, 4.2, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#cbd5e1'
    ctx.beginPath()
    ctx.arc(wx, -3.2, 1.7, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

export default function HeroParcels() {
  // 휴대폰 · 태블릿(1024px 미만)은 연출 없이 정지 화면 (움직임 줄이기와 같게)
  const desk = useDesktop()
  const reduce = useReducedMotion() || !desk
  const ref = useRef(null)
  const hintRef = useRef(null) // 처음 한 번 안내 (한 번 모아 보면 바로 숨기고 다시 안 띄움)
  const [hint] = useState(() => { try { return !localStorage.getItem('hp-hint') } catch { return true } })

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
      p.s = rand(8, 14)
      p.rot = rand(-0.06, 0.06)
      p.vr = rand(-0.03, 0.03)
      const a = rand(0, Math.PI * 2)
      const sp = rand(7, 15)
      p.bx = Math.cos(a) * sp
      p.by = Math.sin(a) * sp
      p.vx = p.bx
      p.vy = p.by
      p.tone = Math.random() < 0.55 ? 0 : 1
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
    const count = W < 768 ? 10 : 26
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
        if (Math.abs(p.rot) > 0.08) p.vr = -p.vr // 살짝만 기울었다 돌아옴 (위에서 본 상자가 뒤집혀 보이지 않게)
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
          if (hintRef.current) hintRef.current.style.display = 'none'
          try { localStorage.setItem('hp-hint', '1') } catch { /* 저장 못 하면 다음에 또 보임 */ }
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
            pins.push({ x: crate.x, y: crate.y + 14, t0: now, label: first ? '상차' : '하차', color: first ? ['#3b82f6', '#1d4ed8'] : ['#8b5cf6', '#6d28d9'] })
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
      for (const p of ps) if (!p.held) drawBox(ctx, p.x, p.y, p.s, p.rot, p.a * (0.18 + p.s / 70), p.tone, 0.05)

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
        // 길 바탕(흰 테두리) → 남은 길 점선 → 지나온 길 남색
        ctx.strokeStyle = 'rgba(255,255,255,0.95)'
        ctx.lineWidth = 9
        ctx.beginPath()
        for (let i = 0; i <= 48 * draw; i += 1) { const q = at(i / 48); if (i === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y) }
        ctx.stroke()
        ctx.setLineDash([1, 7])
        ctx.strokeStyle = '#94a3b8'
        ctx.lineWidth = 3.5
        ctx.beginPath()
        for (let i = 0; i <= 48 * draw; i += 1) { const q = at(i / 48); if (i === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y) }
        ctx.stroke()
        ctx.setLineDash([])
        if (drive > 0) {
          ctx.strokeStyle = '#4338ca'
          ctx.lineWidth = 5
          ctx.beginPath()
          for (let i = 0; i <= Math.ceil(48 * drive); i += 1) { const q = at(Math.min(drive, i / 48)); if (i === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y) }
          ctx.stroke()
        }
        ctx.restore()
        if (tt > 700 && drive < 1) {
          const q = at(drive)
          const q2 = at(Math.min(1, drive + 0.02))
          drawTruck(ctx, q.x, q.y + 2, q2.x >= q.x ? 1 : -1, fa, Math.sin(now / 70) * 0.5)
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
        ctx.translate(x + 13, y - 42)
        ctx.scale(k, k)
        ctx.fillStyle = '#16a34a'
        ctx.strokeStyle = '#fff'
        ctx.lineWidth = 2.5
        ctx.beginPath()
        ctx.arc(0, 0, 11, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
        ctx.lineWidth = 2.6
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        ctx.beginPath()
        ctx.moveTo(-4.5, 0.3)
        ctx.lineTo(-1.2, 3.6)
        ctx.lineTo(4.8, -3)
        ctx.stroke()
        ctx.restore()
      }

      // 모인 큰 상자 + 내려앉기까지 남은 시간 고리 (옅은 바탕 고리 위로 남색이 채워짐)
      if (crate) {
        const age = now - crate.t0
        const k = easeOutBack(clamp01(age / 320))
        const s = (24 + crate.members.length * 1.4) * k
        const r = s * 0.85
        ctx.save()
        ctx.lineWidth = 3
        ctx.lineCap = 'round'
        ctx.strokeStyle = 'rgba(199,210,254,0.7)'
        ctx.beginPath()
        ctx.arc(crate.x, crate.y, r, 0, Math.PI * 2)
        ctx.stroke()
        ctx.strokeStyle = '#4f46e5'
        ctx.beginPath()
        ctx.arc(crate.x, crate.y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp01(age / LAND_MS))
        ctx.stroke()
        ctx.restore()
        drawBox(ctx, crate.x, crate.y + Math.sin(age / 160) * 1.2, s, 0, 1, 0, 0.18)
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
  // 처음 한 번만 아주 작은 안내 (3.5초 뒤 사라짐, 한 번 모아 보면 다시 안 띄움)
  // 감싸는 칸만 잘라 냄 (섹션 자체에 overflow-hidden 을 주면 요금 검색 펼침 목록이 잘림)
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <canvas ref={ref} className="absolute inset-0 h-full w-full" />
      {hint && (
        <span ref={hintRef} className="hp-hint absolute bottom-3 right-4 inline-flex h-8 items-center gap-1.5 rounded-full bg-white/95 px-3 text-[14px] text-slate-600 shadow-[0_4px_14px_rgba(15,23,42,0.08)] ring-1 ring-slate-200">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 3l14 8-6 1.5L10 19z" /></svg>
          빈 곳에 마우스를 잠깐 올려 두면 상자가 모여요
        </span>
      )}
    </div>
  )
}
