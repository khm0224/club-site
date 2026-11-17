import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { recognizeLicense } from '../../api/authApi'
import { errorMessage } from '../../api/axios'
import { FOCUS } from '../common/ui'

function ScanScreen({ children, onClose }) {
  const dialog = useRef(null)
  useEffect(() => {
    const element = dialog.current
    const opener = document.activeElement
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    element.showModal()
    return () => {
      element.close()
      document.body.style.overflow = overflow
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [])
  return (
    <dialog ref={dialog} aria-labelledby="license-scan-title" onCancel={(e) => { e.preventDefault(); onClose() }}
      className="fixed inset-0 m-0 flex h-dvh max-h-none w-screen max-w-none flex-col overflow-hidden border-0 bg-black p-0 text-white backdrop:bg-black">
      {children}
    </dialog>
  )
}

export default function LicenseScanButton({ disabled, onRecognized, onBusyChange }) {
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [starting, setStarting] = useState(false)
  const [cameraOn, setCameraOn] = useState(false)
  const [frameReady, setFrameReady] = useState(false)
  const [autoPaused, setAutoPaused] = useState(false)
  const [scanHint, setScanHint] = useState('면허증을 테두리 안에 맞추면 자동으로 인식해요')
  const video = useRef(null)
  const stream = useRef(null)
  const cameraSession = useRef(0)
  const photoInput = useRef(null)
  const request = useRef(null)
  const capturing = useRef(false)
  const scanCurrentFrame = useRef(null)

  useEffect(() => {
    if (!open || !cameraOn || !frameReady || autoPaused) return
    let cancelled = false
    let timer
    const tick = async () => {
      if (cancelled) return
      // 이전 인식이 끝난 뒤에만 다음 프레임을 보낸다. 숨겨진 페이지에서는 요청하지 않는다.
      if (document.visibilityState === 'visible') await scanCurrentFrame.current?.()
      if (!cancelled) timer = setTimeout(tick, 2500)
    }
    timer = setTimeout(tick, 1500)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [open, cameraOn, frameReady, autoPaused])

  useEffect(() => () => {
    cameraSession.current += 1
    stream.current?.getTracks().forEach((track) => track.stop())
    request.current?.abort()
    onBusyChange(false)
  }, [onBusyChange])

  const stopCamera = () => {
    cameraSession.current += 1
    stream.current?.getTracks().forEach((track) => track.stop())
    stream.current = null
    if (video.current) video.current.srcObject = null
    setCameraOn(false)
    setFrameReady(false)
    setStarting(false)
  }

  const close = () => {
    request.current?.abort()
    request.current = null
    setPending(false)
    onBusyChange(false)
    stopCamera()
    setOpen(false)
  }

  const startCamera = async () => {
    if (starting || request.current) return
    setError('')
    setAutoPaused(false)
    setScanHint('면허증을 테두리 안에 맞추면 자동으로 인식해요')
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('카메라 미리보기는 HTTPS 또는 PC의 localhost에서 사용할 수 있어요. 현재 주소에서는 저장된 사진을 선택해 주세요.')
      return
    }
    const session = ++cameraSession.current
    setStarting(true)
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } },
        audio: false,
      })
      // 권한 확인 중 창을 닫았다면 늦게 열린 카메라도 즉시 종료한다.
      if (session !== cameraSession.current || !video.current) {
        media.getTracks().forEach((track) => track.stop())
        return
      }
      stream.current = media
      video.current.srcObject = media
      setCameraOn(true)
      await video.current.play()
    } catch {
      if (session === cameraSession.current) {
        stopCamera()
        setError('카메라를 열 수 없습니다. 카메라 연결과 브라우저 권한을 확인하거나 저장된 사진을 선택해 주세요.')
      }
    } finally {
      if (session === cameraSession.current) setStarting(false)
    }
  }

  const recognize = async (file, automatic = false) => {
    if (!file || request.current) return
    setError('')
    if (!['image/jpeg', 'image/png'].includes(file.type) || !file.size || file.size > 4 * 1024 * 1024) {
      setError('4 MiB 이하의 JPG 또는 PNG 사진을 선택해 주세요.')
      if (automatic) setAutoPaused(true)
      return
    }
    if (!automatic) stopCamera()
    const controller = new AbortController()
    request.current = controller
    setPending(true)
    onBusyChange(true)
    try {
      const response = await recognizeLicense(file, controller.signal)
      if (controller.signal.aborted) return
      if (typeof response.data?.licenseNumber !== 'string') {
        setError('인식 결과를 확인할 수 없습니다. 다시 시도해 주세요.')
        setAutoPaused(true)
        return
      }
      onRecognized(response.data.licenseNumber)
      close()
    } catch (err) {
      if (!controller.signal.aborted) {
        if (automatic && err.response?.status === 422) {
          setScanHint('번호가 선명하게 보이도록 맞춰 주세요. 자동으로 다시 인식해요.')
          return
        }
        if (automatic) setAutoPaused(true)
        setError(err.code === 'ECONNABORTED'
          ? '인식 시간이 초과되었습니다. 다시 시도하거나 직접 입력해 주세요.'
          : errorMessage(err, '사진 인식에 실패했습니다. 다시 시도해 주세요.'))
      }
    } finally {
      if (!controller.signal.aborted) {
        request.current = null
        setPending(false)
        onBusyChange(false)
      }
    }
  }

  const selectPhoto = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) void recognize(file)
  }

  const scanFrame = async () => {
    const preview = video.current
    if (starting || capturing.current || request.current || !frameReady || !preview || preview.readyState < 2) return
    setError('')
    const canvas = document.createElement('canvas')
    // 화면에 보이는 카메라 영역과 OCR로 보내는 영역을 맞춘다.
    const bounds = preview.getBoundingClientRect()
    const displayRatio = bounds.width / bounds.height
    let sourceWidth = preview.videoWidth
    let sourceHeight = preview.videoHeight
    if (sourceWidth / sourceHeight > displayRatio) sourceWidth = sourceHeight * displayRatio
    else sourceHeight = sourceWidth / displayRatio
    const scale = Math.min(1, 1920 / Math.max(sourceWidth, sourceHeight))
    canvas.width = Math.round(sourceWidth * scale)
    canvas.height = Math.round(sourceHeight * scale)
    const context = canvas.getContext('2d')
    if (!context) {
      setError('스캔 이미지를 만들 수 없습니다. 다시 시도해 주세요.')
      setAutoPaused(true)
      return
    }
    const session = cameraSession.current
    capturing.current = true
    try {
      context.drawImage(preview, (preview.videoWidth - sourceWidth) / 2, (preview.videoHeight - sourceHeight) / 2,
        sourceWidth, sourceHeight, 0, 0, canvas.width, canvas.height)
      const photo = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92))
      if (session !== cameraSession.current) return
      if (photo) await recognize(photo, true)
      else {
        setError('스캔 이미지를 만들 수 없습니다. 다시 시도해 주세요.')
        setAutoPaused(true)
      }
    } catch {
      if (session === cameraSession.current) {
        setError('스캔 이미지를 만들 수 없습니다. 다시 시도해 주세요.')
        setAutoPaused(true)
      }
    } finally {
      capturing.current = false
    }
  }

  // 자동 스캔 타이머는 재렌더링 후 최신 카메라 상태와 콜백을 사용한다.
  useEffect(() => { scanCurrentFrame.current = scanFrame })

  return (
    <>
      <button
        type="button"
        aria-label="면허증 스캔"
        title="면허증 스캔"
        disabled={disabled || pending}
        onClick={() => {
          setError('')
          flushSync(() => setOpen(true))
          void startCamera()
        }}
        className={`absolute right-1 top-1/2 flex h-9 w-10 -translate-y-1/2 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 transition-colors hover:bg-indigo-100 disabled:opacity-50 motion-reduce:transition-none ${FOCUS}`}
      >
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M14.5 4h-5L7.5 7H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3.5z" />
          <circle cx="12" cy="13.5" r="4" />
        </svg>
      </button>
      {open && (
        <ScanScreen onClose={close}>
          <input ref={photoInput} type="file" accept="image/jpeg,image/png" hidden onChange={selectPhoto} />
          <header className="z-10 shrink-0 bg-slate-950 px-4 pb-4 pt-[max(12px,env(safe-area-inset-top))] sm:px-6">
            <div className="flex items-center gap-3">
              <button type="button" aria-label="스캔 닫기" onClick={close} className={`flex h-12 w-12 items-center justify-center rounded-full hover:bg-white/15 ${FOCUS}`}>
                <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m14 5-7 7 7 7M7 12h14" /></svg>
              </button>
              <h2 id="license-scan-title" className="text-lg font-semibold">운전면허 스캔</h2>
            </div>
            <button type="button" disabled={pending || starting} onClick={() => photoInput.current?.click()}
              className={`mt-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-indigo-700 px-4 text-sm font-semibold hover:bg-indigo-600 disabled:opacity-50 ${FOCUS}`}>
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4" /><circle cx="8" cy="8" r="1" /><path d="m3 17 6-6 4 4 3-3 5 5" /></svg>
              앨범
            </button>
          </header>
          <div className="relative min-h-0 flex-1 overflow-hidden bg-slate-950">
            <video ref={video} muted playsInline hidden={!cameraOn} onLoadedData={() => setFrameReady(true)} className="absolute inset-0 h-full w-full object-cover" />
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6" aria-hidden="true">
              <div className="relative aspect-[1.58] w-full max-w-md rounded-2xl shadow-[0_0_0_100vmax_rgb(0_0_0/0.25)]">
                <span className="absolute -left-0.5 -top-0.5 h-9 w-9 rounded-tl-2xl border-l-4 border-t-4 border-indigo-500" />
                <span className="absolute -right-0.5 -top-0.5 h-9 w-9 rounded-tr-2xl border-r-4 border-t-4 border-indigo-500" />
                <span className="absolute -bottom-0.5 -left-0.5 h-9 w-9 rounded-bl-2xl border-b-4 border-l-4 border-indigo-500" />
                <span className="absolute -bottom-0.5 -right-0.5 h-9 w-9 rounded-br-2xl border-b-4 border-r-4 border-indigo-500" />
              </div>
              <p className="z-10 mt-6 text-center text-sm font-medium text-white [text-shadow:0_1px_4px_rgb(0_0_0/0.8)]">면허증을 테두리 안에 맞춰 주세요</p>
            </div>
            {starting && <div role="status" className="absolute inset-0 flex items-center justify-center bg-slate-950/65"><p className="rounded-full bg-indigo-950/90 px-5 py-3 text-sm font-medium">카메라 준비 중…</p></div>}
          </div>
          <footer className="z-10 shrink-0 bg-slate-950 px-6 pb-[max(20px,env(safe-area-inset-bottom))] pt-4">
            {error && <p role="alert" className="mx-auto mb-4 max-w-lg rounded-xl bg-rose-950 px-4 py-3 text-sm text-rose-100">{error}</p>}
            <p role="status" className="mx-auto flex max-w-sm items-center justify-center gap-2 text-center text-sm font-medium text-indigo-200">
              {cameraOn && !autoPaused && <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full bg-indigo-400 ${pending ? 'animate-pulse motion-reduce:animate-none' : ''}`} />}
              {pending ? '면허번호를 인식하고 있어요…' : scanHint}
            </p>
            {!pending && !starting && (!cameraOn || autoPaused) && <button type="button" onClick={() => {
              if (cameraOn) { setError(''); setAutoPaused(false) }
              else void startCamera()
            }} className={`mx-auto mt-4 flex h-12 w-full max-w-sm items-center justify-center rounded-full bg-indigo-700 text-sm font-semibold text-white hover:bg-indigo-600 ${FOCUS}`}>
              {cameraOn ? '자동 인식 다시 시도' : '카메라 다시 열기'}
            </button>}
            <p className="mt-3 text-center text-xs leading-relaxed text-white/65">스캔 이미지는 번호 인식을 위해 NAVER Cloud로 전송돼요.</p>
          </footer>
        </ScanScreen>
      )}
    </>
  )
}
