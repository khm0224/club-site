/** ▾ 조건 안: [이름, 값] 목록. 이름 96px(휴대폰 80px) 16px 700 neutral-600 · 값 18px(휴대폰 17px) 800 */
export default function FactList({ facts }) {
  return (
    <dl>
      {facts.map(([label, value]) => (
        <div key={label} className="grid grid-cols-[80px_minmax(0,1fr)] gap-3 border-b border-neutral-200 py-2 last:border-b-0 sm:grid-cols-[96px_minmax(0,1fr)]">
          <dt className="text-[16px] font-bold leading-[26px] text-neutral-600">{label}</dt>
          <dd className="whitespace-pre-wrap break-words text-[17px] font-extrabold leading-[26px] text-neutral-900 sm:text-[18px]">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
