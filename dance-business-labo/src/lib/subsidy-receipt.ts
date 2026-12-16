type SubsidyState = {
  amount: number
  subsidy_amount: number
  subsidy_received: boolean
  subsidy_received_date?: string | null
}

export type SubsidyPatch = Partial<Pick<SubsidyState, 'subsidy_amount' | 'subsidy_received' | 'subsidy_received_date'>>

export function subsidyReceiptPatch(before: SubsidyState, body: Record<string, unknown>, today: string): SubsidyPatch {
  const keys = ['subsidy_amount', 'subsidy_received', 'subsidy_received_date'] as const
  if (!keys.some(key => body[key] !== undefined)) return {}
  const amount = body.amount === undefined ? before.amount : body.amount
  const subsidy = body.subsidy_amount === undefined ? before.subsidy_amount : body.subsidy_amount
  if (typeof amount !== 'number' || typeof subsidy !== 'number' || !Number.isFinite(subsidy) || subsidy < 0 || subsidy > amount) {
    throw new Error('助成クーポン充当額は支払い金額以内で入力してください。')
  }
  const received = body.subsidy_received === undefined ? before.subsidy_received : body.subsidy_received
  if (typeof received !== 'boolean') throw new Error('入金状態が正しくありません。')
  const date = body.subsidy_received_date === undefined ? before.subsidy_received_date ?? null : body.subsidy_received_date
  if (subsidy === 0 || !received) return { subsidy_amount: subsidy, subsidy_received: false, subsidy_received_date: null }
  // An old received row with no known date remains valid until its receipt date is edited.
  if (!date && (!before.subsidy_received || body.subsidy_received_date !== undefined)) {
    throw new Error('実際に振り込まれた入金日を入力してください。')
  }
  if (date !== null) {
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      Number.isNaN(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) {
      throw new Error('入金日を正しい日付で入力してください。')
    }
    if (date > today) throw new Error('入金日は今日以前の日付で入力してください。')
  }
  return { subsidy_amount: subsidy, subsidy_received: true, subsidy_received_date: date as string | null }
}
