import { Link } from 'react-router-dom'
import { FOCUS } from '../components/common/ui'

export default function NotFoundPage() {
  return (
    <div className="grid min-h-screen place-items-center px-4 text-center">
      <div>
        <p className="text-6xl font-extrabold text-indigo-700">404</p>
        <h1 className="mt-3 text-lg font-semibold text-slate-800">페이지를 찾을 수 없습니다.</h1>
        <Link to="/" className={`mt-6 inline-block rounded-xl bg-indigo-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800 ${FOCUS}`}>처음으로</Link>
      </div>
    </div>
  )
}
