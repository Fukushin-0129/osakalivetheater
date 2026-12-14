import type { TicketCard } from '@/lib/ticket-cards'

type HistoryCard = TicketCard & { expires_at?: string | null; ticket_types?: { name: string } | null }

export default function TicketHistory({ cards }: { cards: HistoryCard[] }) {
  if (!cards.length) return null
  return (
    <details className="mt-4 border-t border-gray-100 pt-3">
      <summary className="cursor-pointer text-sm font-medium text-indigo-600">購入・使用履歴（{cards.length}件）</summary>
      <ul className="mt-3 space-y-3 text-sm">
        {cards.map(card => (
          <li key={card.id} className="border border-gray-100 rounded-lg p-3">
            <div className="font-medium text-gray-700">{card.ticket_types?.name ?? 'チケット'}</div>
            <div className="text-xs text-gray-500 mt-1">購入日：{card.purchased_at} ／ 使用：{card.used_count ?? 0}/{card.total_count}回 ／ 残り：{Math.max(0, card.total_count - (card.used_count ?? 0))}回</div>
            {card.expires_at && <div className="text-xs text-gray-400 mt-1">有効期限：{card.expires_at}</div>}
          </li>
        ))}
      </ul>
    </details>
  )
}
