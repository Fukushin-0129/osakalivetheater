type Props = { usedCount?: number; usedDates?: string[]; reservedDate?: string; compact?: boolean }
function shortDate(date: string) {
 const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date)
 return match ? Number(match[2])+'/'+Number(match[3]) : '参加済'
}
export default function LessonTicketSlots({usedCount=0,usedDates=[],reservedDate,compact=false}:Props) {
 const used=Math.min(4,Math.max(0,Math.trunc(usedCount)))
 const marks=Array.from({length:4},(_,i)=>{
  const attended=i<used, reserved=!attended&&i===used&&!!reservedDate
  return {attended,reserved,text:attended?(usedDates[i]?shortDate(usedDates[i]):'参加済'):reserved?shortDate(reservedDate!):String(i+1),label:attended?'参加済':reserved?'予約・未確定':'未使用'}
 })
 return <svg viewBox={compact?'0 0 320 64':'0 0 320 98'} role="img" className={compact?'w-44 shrink-0':'mx-auto block w-full max-w-sm'} aria-label={marks.map((m,i)=>(i+1)+'回目：'+m.text+' '+m.label).join('、')}>
  {marks.map((m,i)=><g key={i}>
   <circle cx={40+i*80} cy="32" r="27" fill={m.attended?'#2563eb':m.reserved?'#eef2ff':'transparent'} stroke={m.attended?'#bfdbfe':compact?'rgba(255,255,255,0.8)':'#818cf8'} strokeWidth="2" strokeDasharray={m.reserved?'4 3':undefined}/>
   <text x={40+i*80} y="38" textAnchor="middle" fontFamily="sans-serif" fontWeight="700" fontSize={m.attended||m.reserved?16:22} fill={m.attended?'white':m.reserved?'#4338ca':compact?'white':'#4338ca'}>{m.text}</text>
   {!compact&&<text x={40+i*80} y="84" textAnchor="middle" fontFamily="sans-serif" fontSize="12" fill={m.reserved?'#4338ca':'#64748b'}>{m.label}</text>}
  </g>)}
 </svg>
}
