type Card = { id: string; total_count: number; used_count: number | null }

export default function TicketParticipationBadges({ tickets }: { tickets: Card[] }) {
  if (!tickets.length) return null
  return <div className="mt-3 space-y-2" aria-label="チケットの参加の印">
    {tickets.map((ticket, cardIndex) => {
      const total = Math.max(0, Math.trunc(ticket.total_count))
      const used = Math.min(total, Math.max(0, Math.trunc(ticket.used_count ?? 0)))
      return <div key={ticket.id}>
        <p className="mb-1.5 text-xs text-white/90">参加の印{tickets.length > 1 ? `（${cardIndex + 1}枚目）` : ''} · {used} / {total}回</p>
        <div className="flex flex-wrap gap-2" role="img" aria-label={`全${total}回のうち${used}回参加済み`}>
          {Array.from({ length: Math.min(total, 20) }, (_, index) => <span key={index} aria-hidden="true" className={`flex h-9 w-9 items-center justify-center rounded-full border-2 text-sm font-bold shadow-sm ${index < used ? 'border-sky-200 bg-blue-600 text-white' : 'border-white/60 bg-black/20 text-white/70'}`}>
            {index < used ? '✓' : index + 1}
          </span>)}
        </div>
        {total > 20 && <p className="mt-1 text-[10px] text-white/70">最初の20回を表示</p>}
      </div>
    })}
  </div>
}
