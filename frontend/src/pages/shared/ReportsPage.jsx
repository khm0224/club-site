import { useCallback, useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import { getMyReports, getMySanctions } from '../../api/reportApi'
import { errorMessage } from '../../api/axios'
import AppealDialog from '../../components/report/AppealDialog'
import { useModal } from '../../components/report/useModal'
import OfficeReports from '../../components/report/OfficeReports'

/*
 * 내 신고 · 제재 (화주 · 기사 공용, /company/reports · /driver/reports)
 * ① 받은 제재 (D-19): 있을 때만. 사유 · 기간 · 이의 제기 (제재 1건에 한 번) · 관리자 답
 * ② 내가 낸 신고 (D-17): 처리 상황
 * 내가 신고당한 건은 여기 없음 — 서버가 내려 주지 않고, 처리되기 전에는 본인이 알 수도 없음.
 * 두 목록은 따로 불러와서 한쪽이 실패해도 다른 쪽은 보임
 * 겉모양은 화주 · 기사 같이 components/report/OfficeReports (탭 두 개 · 상태색 카드). 데이터 · 동작은 여기
 */

// 신고 상태 → 점 색 · 한 줄 설명 (서버 statusLabel 은 접수 · 검토 중 · 처리함 · 기각)
const STATUS = {
  RECEIVED: { dot: 'bg-amber-500', note: '접수됐어요. 관리자가 곧 확인해요.' },
  IN_REVIEW: { dot: 'bg-indigo-500', note: '관리자가 확인하는 중이에요.' },
  ACTION_TAKEN: { dot: 'bg-emerald-500', note: '확인을 마치고 필요한 조치를 했어요.' },
  DISMISSED: { dot: 'bg-slate-400', note: '확인했지만 조치하지 않았어요.' },
}

export default function ReportsPage() {
  const role = useSelector((s) => s.user?.userType)
  const [reports, setReports] = useState(null)
  const [sanctions, setSanctions] = useState(null)
  const [reportsError, setReportsError] = useState('')
  const [sanctionsError, setSanctionsError] = useState('')
  const [askAppeal, appealDialog] = useModal(AppealDialog)

  const loadReports = useCallback(async () => {
    try {
      const res = await getMyReports()
      setReports(res.data)
      setReportsError('')
    } catch (err) {
      setReportsError(errorMessage(err))
    }
  }, [])
  const loadSanctions = useCallback(async () => {
    try {
      const res = await getMySanctions()
      setSanctions(res.data)
      setSanctionsError('')
    } catch (err) {
      setSanctionsError(errorMessage(err))
    }
  }, [])

  useEffect(() => {
    Promise.resolve().then(() => { loadReports(); loadSanctions() })
  }, [loadReports, loadSanctions])

  // skin: 화주 사무용 판 (AppealDialog skin="office"). 기사는 넘기지 않음 → 기본 판 그대로
  const onAppeal = async (s, skin) => {
    const res = await askAppeal(skin ? { sanction: s, skin } : { sanction: s })
    if (res) await loadSanctions()
  }

  const loadingAll = !reports && !sanctions && !reportsError && !sanctionsError

  // 화주 · 기사 같은 화면 (탭: 내가 낸 신고 / 받은 제재). 기사는 운송번호가 링크가 아니고, 빈 칸에 [운송 내역 보기]
  return (
    <OfficeReports role={role === 'DRIVER' ? 'DRIVER' : 'COMPANY'} {...{ reports, sanctions, reportsError, sanctionsError, loadReports, loadSanctions, loadingAll, appealDialog }}
      onAppeal={(s) => onAppeal(s, 'office')} noteOf={(status) => STATUS[status]?.note ?? ''} />
  )
}
