export type TicketCard = {
  id: string
  student_id: string
  purchased_at: string
  created_at?: string | null
  total_count: number
  used_count: number | null
}
type TicketPayment = { reference_id: string | null; status: string }

// A renewal awaiting payment is not a new purchase. Legacy/manual cards without
// a linked payment remain valid purchases; do not invent missing payment status.
export function splitTicketCards<T extends TicketCard>(cards: readonly T[], payments: readonly TicketPayment[], today: string, paymentsAvailable = true) {
  const byCard = new Map<string, string[]>()
  for (const payment of payments) {
    if (payment.reference_id) byCard.set(payment.reference_id, [...(byCard.get(payment.reference_id) ?? []), payment.status])
  }
  const purchased = paymentsAvailable ? cards.filter(card => {
    const statuses = byCard.get(card.id)
    return card.purchased_at <= today && (!statuses?.length || statuses.includes('completed'))
  }) : []
  const newer = (a: TicketCard, b: TicketCard) =>
    a.purchased_at > b.purchased_at || (a.purchased_at === b.purchased_at && (a.created_at ?? '') > (b.created_at ?? ''))
  const current = cards.filter(card =>
    card.total_count - (card.used_count ?? 0) > 0 ||
    !purchased.some(next => next.student_id === card.student_id && newer(next, card))
  )
  const history = [...cards].sort((a, b) => newer(a, b) ? -1 : newer(b, a) ? 1 : 0)
  return { current, history }
}

// Use the same current cards and JST expiry date on home and reservations.
export function activeLessonTickets<T extends TicketCard & { expires_at?: string | null }>(cards: readonly T[], today: string) {
  return cards.filter(card => card.purchased_at <= today && (!card.expires_at || card.expires_at.slice(0, 10) >= today))
}
