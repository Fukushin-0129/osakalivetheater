'use client'

import { useState } from 'react'

function Medal({ grand }: { grand: boolean }) {
  return <svg viewBox="0 0 120 132" className="mx-auto h-24 w-24" role="img" aria-label={grand ? '14サイクル達成・金色の記念バッジ' : '1サイクル達成・青いバッジ'}>
    <path d="M34 78 24 128 48 115 60 130 68 84M60 84 76 130 89 115 110 124 88 77" fill={grand ? '#7c3aed' : '#1d4ed8'} />
    <path d="m60 3 12 9 15-1 7 13 14 6-1 16 10 12-10 12 1 16-14 6-7 13-15-1-12 9-12-9-15 1-7-13-14-6 1-16L3 58l10-12-1-16 14-6 7-13 15 1Z" fill={grand ? '#fbbf24' : '#60a5fa'} stroke={grand ? '#fef3c7' : '#dbeafe'} strokeWidth="2" />
    <circle cx="60" cy="58" r="38" fill={grand ? '#92400e' : '#1e40af'} stroke={grand ? '#fde68a' : '#bfdbfe'} strokeWidth="2" />
    {grand && <path d="m43 38 6 8 11-14 11 14 6-8-4 16H47Z" fill="#fde68a" />}
    <text x="60" y={grand ? 78 : 69} textAnchor="middle" fill="white" fontSize={grand ? 28 : 32} fontWeight="800">{grand ? '14' : '1'}</text>
    {!grand && <path d="m45 82 10 6 20-12" fill="none" stroke="#bfdbfe" strokeWidth="3" />}
  </svg>
}

export default function CycleBadgePreview() {
  const [stage, setStage] = useState<'progress' | 'cycle' | 'reward'>('progress')
  const grand = stage === 'reward'
  return <section aria-label="サイクルバッジのテスト見本" className="mt-3">
    <p className="mb-2 text-[10px] font-semibold tracking-wide text-amber-100">福山さん限定 · 記録は見本です</p>
    <div className="mb-3 flex gap-1" role="group" aria-label="バッジの見本を切り替え">
      {([{ value: 'progress', label: '普段の表示' }, { value: 'cycle', label: '1サイクル達成' }, { value: 'reward', label: '14サイクル達成' }] as const).map(item => <button key={item.value} type="button" aria-pressed={stage === item.value} onClick={() => setStage(item.value)} className={`flex-1 rounded-lg px-1 py-1 text-[10px] font-semibold ${stage === item.value ? 'bg-white text-indigo-950' : 'bg-white/10 text-white'}`}>{item.label}</button>)}
    </div>
    {stage === 'progress' ? <div className="space-y-3 text-white drop-shadow-md">
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/70 bg-black/15 px-2.5 py-1 text-xs font-semibold text-amber-100"><span aria-hidden="true">♛</span> 14サイクル達成 × 2</span>
        <span className="text-xs">次の達成へ <strong>5 / 14</strong></span>
      </div>
      <div className="flex justify-between gap-1" role="img" aria-label="次の14サイクルのうち5サイクル達成">
        {Array.from({length: 14}, (_, index) => <span key={index} className={`h-2.5 flex-1 rounded-full border ${index < 5 ? 'border-sky-200 bg-blue-500' : 'border-white/60 bg-transparent'}`} />)}
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs">今のサイクル</span>
        <div className="flex gap-2" role="img" aria-label="今の4回のうち2回参加済み">
          {['✓', '✓', '3', '4'].map((mark, index) => <span key={index} className={`flex h-7 w-7 items-center justify-center rounded-full border text-xs font-bold ${index < 2 ? 'border-blue-200 bg-blue-600' : 'border-white/70 bg-transparent'}`}>{mark}</span>)}
        </div>
      </div>
    </div> : <div className={`rounded-xl p-3 text-center ${grand ? 'border border-amber-200/60 bg-gradient-to-br from-purple-950/90 via-indigo-950/90 to-amber-900/70' : 'bg-blue-950/50'}`}>
      <Medal grand={grand} />
      <p className={`text-base font-bold ${grand ? 'text-amber-200' : 'text-blue-100'}`}>{grand ? '14サイクル達成！' : '1サイクル達成！'}</p>
      <p className="mt-1 text-xs text-white/80">{grand ? '56回の積み重ねに、特別なバッジ' : '4回の積み重ねが、ひとつの勲章に'}</p>
      {grand ? <div className="mt-3 rounded-lg border border-amber-200 bg-amber-100 px-3 py-2 text-amber-950"><p className="text-sm font-bold">レッスン1回無料券</p><p className="text-[10px]">獲得時の見本 · 実際には発行されません</p></div> : <p className="mt-3 text-xs font-semibold text-blue-100">無料レッスンまで、あと13サイクル</p>}
    </div>}
    <p className="mt-2 text-[10px] leading-relaxed text-white/70">見本の数字です。実際の記録・特典は変更しません。</p>
  </section>
}
