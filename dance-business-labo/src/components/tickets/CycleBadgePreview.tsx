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

export function CycleAchievementEmblem() {
  return <svg viewBox="0 0 48 54" className="h-10 w-9 shrink-0 drop-shadow-md" role="img" aria-label="14サイクルを2回達成した記念エンブレム（見本）">
    <path d="m12 31-4 21 13-6 5 7 4-22m-4 0 5 22 6-7 9 4-7-22" fill="#7c3aed" />
    <path d="m24 1 6 4 7 1 3 6 6 5-2 7 1 7-7 3-5 6-7-1-7 2-5-6-7-3 1-7-2-7 6-5 3-7 7-1Z" fill="#fbbf24" stroke="#fef3c7" />
    <circle cx="24" cy="21" r="14" fill="#78350f" stroke="#fde68a" />
    <path d="m15 12 4 4 5-6 5 6 4-4-2 8H17Z" fill="#fde68a" />
    <text x="24" y="31" textAnchor="middle" fontSize="14" fontWeight="800" fill="white">2</text>
  </svg>
}

function TapShoe({ index, completed }: { index: number; completed: boolean }) {
  const colour = `hsl(${220 - index * 220 / 13} 85% 60%)`
  return <svg viewBox="0 0 30 50" className={`h-10 w-6 ${index % 2 ? 'translate-y-1 rotate-[12deg]' : '-rotate-[12deg]'}`} aria-hidden="true" style={{ color: colour, opacity: completed ? 1 : 0.35 }}>
    <path d="M13 2C5 2 2 9 3 18l5 15-1 10c0 5 14 6 15 0l-1-13 5-14C29 8 22 1 13 2Z" fill={completed ? 'currentColor' : 'transparent'} stroke="currentColor" strokeWidth="2" />
    <path d="M5 12c4-5 13-5 19 0M10 20l8 2m-8 3 8 2m-7 3 7 2" fill="none" stroke={completed ? 'white' : 'currentColor'} strokeWidth="1.5" strokeLinecap="round" />
    <path d="M7 7c3-3 11-3 14 1l-1 4H7Zm3 32h9v5h-9Z" fill={completed ? '#e2e8f0' : 'transparent'} stroke={completed ? '#94a3b8' : 'currentColor'} strokeWidth="1" />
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
      <div className="flex items-center justify-between text-xs"><span>次の14サイクルへ</span><strong>5 / 14</strong></div>
      <div className="grid grid-cols-7 gap-x-2 gap-y-1" role="img" aria-label="青から赤へ進む14足のタップシューズ。5サイクル達成、あと9サイクル">
        {Array.from({length: 14}, (_, index) => <span key={index} className="flex justify-center"><TapShoe index={index} completed={index < 5} /></span>)}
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
