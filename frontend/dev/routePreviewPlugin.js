import { Buffer } from 'node:buffer'
import process from 'node:process'
import { loadEnv } from 'vite'

// 테스트 전용: vite.config.js의 import/plugin 항목과 dev/ 폴더를 지우면 제거됩니다.
// REST 키는 VITE_ 접두사 없이 서버에서만 읽습니다. 등록·견적·DB와 연결하지 않습니다.
const ENDPOINT = '/__dev/route-preview'

function fail(status, message) {
  return Object.assign(new Error(message), { status })
}

export function routeLegs(body) {
  const points = body?.points
  const roundTrip = body?.roundTrip === true
  if (!Array.isArray(points) || points.length < (roundTrip ? 3 : 2) || points.length > (roundTrip ? 4 : 3)) {
    throw fail(400, '상차지·목적지와 최대 1곳의 경유지 좌표가 필요해요.')
  }
  if (points.some((p) => !Number.isFinite(p?.lat) || !Number.isFinite(p?.lng)
    || p.lat < 33 || p.lat > 39.5 || p.lng < 124 || p.lng > 132)) {
    throw fail(400, '국내 주소의 올바른 좌표를 선택해 주세요.')
  }
  if (!roundTrip) return [points]
  const origin = points[0]
  const end = points.at(-1)
  if (origin.lat !== end.lat || origin.lng !== end.lng) {
    throw fail(400, '왕복의 복귀지는 처음 상차지여야 해요.')
  }
  const outbound = points.slice(0, -1)
  return [outbound, [outbound.at(-1), origin]]
}

export async function findPreviewRoute(body, key, fetchRoute = fetch) {
  const legs = routeLegs(body)
  if (!key?.trim()) {
    throw fail(503, 'frontend/.env.local에 KAKAO_REST_API_KEY를 설정하고 개발 서버를 재시작해 주세요.')
  }
  const results = []
  for (const points of legs) {
    const coordinate = (p) => `${p.lng},${p.lat}`
    const url = new URL('https://apis-navi.kakaomobility.com/v1/directions')
    url.searchParams.set('origin', coordinate(points[0]))
    url.searchParams.set('destination', coordinate(points.at(-1)))
    if (points.length > 2) url.searchParams.set('waypoints', points.slice(1, -1).map(coordinate).join('|'))
    url.searchParams.set('priority', 'RECOMMEND')
    url.searchParams.set('summary', 'false')
    url.searchParams.set('alternatives', 'false')
    let response
    try {
      response = await fetchRoute(url, {
        headers: { Authorization: `KakaoAK ${key.trim()}` },
        signal: AbortSignal.timeout(10000),
      })
    } catch {
      throw fail(502, '길찾기 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.')
    }
    if (!response.ok) {
      if ([401, 403].includes(response.status)) throw fail(502, '카카오 REST API 키와 길찾기 API 사용 권한을 확인해 주세요.')
      if (response.status === 429) throw fail(429, '길찾기 호출 한도를 초과했어요. 잠시 후 다시 시도해 주세요.')
      throw fail(502, '길찾기 요청에 실패했어요. 주소를 확인하고 다시 시도해 주세요.')
    }
    let data
    try { data = await response.json() } catch { throw fail(502, '길찾기 응답을 읽지 못했어요.') }
    const route = data?.routes?.[0]
    if (route?.result_code !== 0) throw fail(422, '선택한 지점을 연결하는 자동차 경로를 찾지 못했어요.')
    const distanceMeters = route.summary?.distance
    const paths = (route.sections || []).map((section) => (section.roads || []).flatMap((road) => {
      const v = road.vertexes || []
      if (v.length % 2 !== 0) throw fail(502, '길찾기 경로 좌표가 올바르지 않아요.')
      const pairs = []
      for (let i = 0; i < v.length; i += 2) {
        if (!Number.isFinite(v[i]) || !Number.isFinite(v[i + 1])) throw fail(502, '길찾기 경로 좌표가 올바르지 않아요.')
        pairs.push([v[i], v[i + 1]])
      }
      return pairs
    })).filter((path) => path.length > 1)
    if (!Number.isFinite(distanceMeters) || distanceMeters < 0 || !paths.length) {
      throw fail(502, '길찾기 응답에 거리 또는 경로가 없어요.')
    }
    results.push({ distanceMeters, paths })
  }
  return { distanceMeters: results.reduce((sum, leg) => sum + leg.distanceMeters, 0), legs: results }
}

export default function routePreviewPlugin() {
  return {
    name: 'dev-route-preview',
    apply: 'serve',
    configureServer(server) {
      const env = loadEnv(server.config.mode, server.config.envDir, 'KAKAO_')
      const key = process.env.KAKAO_REST_API_KEY || env.KAKAO_REST_API_KEY
      server.middlewares.use(async (req, res, next) => {
        if (req.url?.split('?')[0] !== ENDPOINT) return next()
        const send = (status, value) => {
          res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
          res.end(JSON.stringify(value))
        }
        if (req.method !== 'POST') return send(405, { message: 'POST 요청만 가능해요.' })
        // 다른 사이트가 개발 서버의 키로 요청을 보내지 못하게 합니다.
        if (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`
          && req.headers.origin !== `https://${req.headers.host}`) return send(403, { message: '허용하지 않은 요청이에요.' })
        try {
          const chunks = []
          let size = 0
          for await (const chunk of req) {
            size += Buffer.byteLength(chunk)
            if (size > 4096) throw fail(413, '요청이 너무 커요.')
            chunks.push(chunk)
          }
          let body
          try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch { throw fail(400, '좌표 요청 형식이 올바르지 않아요.') }
          send(200, await findPreviewRoute(body, key))
        } catch (error) {
          send(error.status || 502, { message: error.status ? error.message : '길찾기 처리 중 문제가 생겼어요.' })
        }
      })
    },
  }
}
