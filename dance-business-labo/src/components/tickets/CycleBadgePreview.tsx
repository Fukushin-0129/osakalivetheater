'use client'

import { useState } from 'react'
import { cycleProgress } from '@/lib/member-cycles'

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

export function CycleAchievementEmblem({ completedRounds }: { completedRounds?: number } = {}) {
  const [sampleCount, setCount] = useState(2)
  const count = completedRounds ?? sampleCount
  if (count < 1) return null
  const elite = count >= 10
  const jewel = count >= 5
  return <div className="flex shrink-0 items-center gap-1">
    <svg viewBox="0 0 80 78" className="h-14 w-14 shrink-0 drop-shadow-md" role="img" aria-label={`14サイクルを${count}回達成した記念エンブレム`}>
      {elite && <g fill="#e2e8f0" stroke="#94a3b8" strokeWidth="0.7"><path d="M27 29 2 19l6 12-5 1 10 9-4 2 17 8Zm26 0 25-10-6 12 5 1-10 9 4 2-17 8Z" /><path d="m8 30 15 6m-9 5 10 2m48-13-15 6m9 5-10 2" stroke="#64748b" /></g>}
      <path d="m27 47-7 28 17-8 7 10 5-30m-5 0 8 30 7-10 14 6-10-30" fill={elite ? '#be123c' : '#7c3aed'} stroke={elite ? '#fda4af' : '#c4b5fd'} strokeWidth="0.7" />
      {jewel && <g fill="none" stroke={elite ? '#fef3c7' : '#fde68a'} strokeWidth="2"><path d="M21 61C6 48 9 27 20 20m39 41c15-13 12-34 1-41" />{[0,1,2,3,4].map(i => <g key={i}><ellipse cx={12 + i * 1.2} cy={30 + i * 5.4} rx="2" ry="4" transform={`rotate(-35 ${12+i*1.2} ${30+i*5.4})`} /><ellipse cx={68-i*1.2} cy={30+i*5.4} rx="2" ry="4" transform={`rotate(35 ${68-i*1.2} ${30+i*5.4})`} /></g>)}</g>}
      <path d="m40 9 8 5 10 1 4 9 8 6-3 10 1 10-10 4-7 8-10-1-10 3-7-8-10-4 2-10-3-10 8-7 4-10 10-1Z" fill={elite ? '#f8fafc' : '#fbbf24'} stroke={elite ? '#cbd5e1' : '#fef3c7'} strokeWidth="2" />
      <circle cx="40" cy="36" r="20" fill={elite ? '#881337' : jewel ? '#064e3b' : '#78350f'} stroke={elite ? '#fbbf24' : '#fde68a'} strokeWidth="2" />
      <path d={elite ? 'm27 20 4 5 4-9 5 7 5-7 4 9 4-5-3 13H30Z' : 'm28 24 5 5 7-8 7 8 5-5-3 11H31Z'} fill="#fde68a" stroke="#d97706" strokeWidth="0.7" />
      <text x="40" y="48" textAnchor="middle" fontSize={elite ? 19 : 21} fontWeight="800" fill="white">{count}</text>
      {jewel && <path d="m40 54 5 4-5 6-5-6Z" fill={elite ? '#fda4af' : '#34d399'} stroke="white" strokeWidth="0.7" />}
      {elite && <g fill="#fde68a"><path d="m40 0 1.5 4.5H46l-3.5 2.7L44 12l-4-3-4 3 1.5-4.8L34 4.5h4.5Z" /><circle cx="20" cy="12" r="2" /><circle cx="60" cy="12" r="2" /></g>}
    </svg>
    {completedRounds === undefined && <label className="text-[9px] text-white/80"><span className="block">見本</span><select aria-label="達成回数のエンブレム見本" value={count} onChange={event => setCount(Number(event.target.value))} className="mt-0.5 rounded border border-white/30 bg-black/40 px-0.5 py-1 text-[10px] text-white"><option value={2}>2回</option><option value={5}>5回</option><option value={10}>10回</option></select></label>}
  </div>
}

function TapShoe({ index, completed }: { index: number; completed: boolean }) {
  const colour = `hsl(${220 - index * 220 / 13} 85% 60%)`
  return <svg viewBox="0 0 30 50" className={`h-auto w-full max-w-6 ${index % 2 ? 'translate-y-1 rotate-[12deg]' : '-rotate-[12deg]'}`} aria-hidden="true" style={{ color: colour, opacity: completed ? 1 : 0.35 }}>
    <path d="M13 2C5 2 2 9 3 18l5 15-1 10c0 5 14 6 15 0l-1-13 5-14C29 8 22 1 13 2Z" fill={completed ? 'currentColor' : 'transparent'} stroke="currentColor" strokeWidth="2" />
    <path d="M5 12c4-5 13-5 19 0M10 20l8 2m-8 3 8 2m-7 3 7 2" fill="none" stroke={completed ? 'white' : 'currentColor'} strokeWidth="1.5" strokeLinecap="round" />
    <path d="M7 7c3-3 11-3 14 1l-1 4H7Zm3 32h9v5h-9Z" fill={completed ? '#e2e8f0' : 'transparent'} stroke={completed ? '#94a3b8' : 'currentColor'} strokeWidth="1" />
  </svg>
}

export default function CycleBadgePreview({ attendanceCount }: { attendanceCount?: number } = {}) {
  const demo = attendanceCount === undefined
  const progress = cycleProgress(attendanceCount ?? 22)
  const [stage, setStage] = useState<'progress' | 'cycle' | 'reward'>('progress')
  const grand = stage === 'reward'
  return <section aria-label={demo ? "サイクルバッジのテスト見本" : "レッスンサイクルの進捗"} className="mt-3">
    {demo && <><p className="mb-2 text-[10px] font-semibold tracking-wide text-amber-100">福山さん限定 · 記録は見本です</p>
    <div className="mb-3 flex gap-1" role="group" aria-label="バッジの見本を切り替え">
      {([{ value: 'progress', label: '普段の表示' }, { value: 'cycle', label: '1サイクル達成' }, { value: 'reward', label: '14サイクル達成' }] as const).map(item => <button key={item.value} type="button" aria-pressed={stage === item.value} onClick={() => setStage(item.value)} className={`flex-1 rounded-lg px-1 py-1 text-[10px] font-semibold ${stage === item.value ? 'bg-white text-indigo-950' : 'bg-white/10 text-white'}`}>{item.label}</button>)}
    </div>
    </>}
    {stage === 'progress' ? <div className="space-y-3 text-white drop-shadow-md">
      <div className="flex items-center justify-between text-xs"><span>次の14サイクルへ</span><strong>{progress.cyclesInRound} / 14</strong></div>
      <div className="grid grid-cols-[repeat(14,minmax(0,1fr))] gap-x-0.5 py-1" role="img" aria-label={`青から赤へ進む14足のタップシューズ。${progress.cyclesInRound}サイクル達成`}>
        {Array.from({length: 14}, (_, index) => <span key={index} className="flex justify-center"><TapShoe index={index} completed={index < progress.cyclesInRound} /></span>)}
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs">今のサイクル</span>
        <div className="flex gap-2" role="img" aria-label={`今の4回のうち${progress.lessonsInCycle}回参加済み`}>
          {Array.from({length:4}, (_,index) => index < progress.lessonsInCycle ? '✓' : String(index+1)).map((mark, index) => <span key={index} className={`flex h-7 w-7 items-center justify-center rounded-full border text-xs font-bold ${index < progress.lessonsInCycle ? 'border-blue-200 bg-blue-600' : 'border-white/70 bg-transparent'}`}>{mark}</span>)}
        </div>
      </div>
    </div> : <div className={`rounded-xl p-3 text-center ${grand ? 'border border-amber-200/60 bg-gradient-to-br from-purple-950/90 via-indigo-950/90 to-amber-900/70' : 'bg-blue-950/50'}`}>
      <Medal grand={grand} />
      <p className={`text-base font-bold ${grand ? 'text-amber-200' : 'text-blue-100'}`}>{grand ? '14サイクル達成！' : '1サイクル達成！'}</p>
      <p className="mt-1 text-xs text-white/80">{grand ? '56回の積み重ねに、特別なバッジ' : '4回の積み重ねが、ひとつの勲章に'}</p>
      {grand ? <div className="mt-3 rounded-lg border border-amber-200 bg-amber-100 px-3 py-2 text-amber-950"><p className="text-sm font-bold">レッスン1回無料券</p><p className="text-[10px]">獲得時の見本 · 実際には発行されません</p></div> : <p className="mt-3 text-xs font-semibold text-blue-100">無料レッスンまで、あと13サイクル</p>}
    </div>}
    {demo ? <p className="mt-2 text-[10px] leading-relaxed text-white/70">見本の数字です。実際の記録・特典は変更しません。</p> : <p className="mt-2 text-[10px] text-white/80">過去の出席・遅刻の記録から集計</p>}
  </section>
}
