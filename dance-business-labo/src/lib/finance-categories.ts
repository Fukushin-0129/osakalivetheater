export type FinanceCategory = {
  id: string
  type: 'income' | 'expense'
  name: string
  is_active: boolean
  is_system: boolean
  created_at: string
}

export function summarizeFinanceCategories(rows: { category: string; type: 'income' | 'expense'; amount: number }[]) {
  const groups = new Map<string, { category: string; type: 'income' | 'expense'; amount: number }>()
  for (const row of rows) {
    const key = JSON.stringify([row.type, row.category])
    const group = groups.get(key) ?? { category: row.category, type: row.type, amount: 0 }
    group.amount += row.amount
    groups.set(key, group)
  }
  return [...groups.values()].sort((a, b) => b.amount - a.amount)
}
