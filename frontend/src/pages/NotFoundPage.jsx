import { Link } from 'react-router-dom'

export default function NotFoundPage() {
  return (
    <div className="grid min-h-screen place-items-center px-4 text-center">
      <div>
        <p className="text-6xl font-extrabold text-indigo-700">404</p>
        <p className="mt-3 font-semibold text-slate-700">페이지를 찾을 수 없습니다.</p>
        <Link to="/" className="mt-6 inline-block rounded-xl bg-indigo-700 px-5 py-2.5 text-sm font-semibold text-white">처음으로</Link>
      </div>
    </div>
  )
}
