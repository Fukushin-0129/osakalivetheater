import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireStaff } from '@/lib/supabase/require-staff'

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const denied = await requireStaff(supabase)
    if (denied) return denied
    const body = await req.json()
    if (!body.request_id || !body.student_id || !/^\d{4}-\d{2}-\d{2}$/.test(body.payment_date ?? '')) {
      return NextResponse.json({ error: '生徒と受取日を指定してください。' }, { status: 400 })
    }
    for (const value of [body.count, body.amount]) {
      if (value != null && (!Number.isSafeInteger(value) || value < 1)) {
        return NextResponse.json({ error: '回数と金額は1以上の整数で入力してください。' }, { status: 400 })
      }
    }
    const { data, error } = await supabase.rpc('receive_cash_ticket', {
      p_request_id: body.request_id, p_student_id: body.student_id, p_date: body.payment_date,
      p_type_id: body.ticket_type_id ?? null, p_count: body.count ?? null,
      p_amount: body.amount ?? null, p_payment_id: body.payment_id ?? null,
    })
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    return NextResponse.json({ data }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return NextResponse.json({ error: '保存結果を確認できませんでした。同じ画面から再試行してください。' }, { status: 500 })
  }
}
