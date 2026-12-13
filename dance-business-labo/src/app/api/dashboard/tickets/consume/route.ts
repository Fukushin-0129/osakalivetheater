import { createClient } from '@/lib/supabase/server'
import { requireStaff } from '@/lib/supabase/require-staff'
import { NextRequest, NextResponse } from 'next/server'

// Compatibility endpoint: attendance now consumes/refunds inside the DB transaction.
// Never decrement here: already-open older clients still call this after saving attendance.
export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const denied = await requireStaff(supabase)
    if (denied) return denied
    const { student_id, lesson_id } = await req.json()
    if (!student_id) return NextResponse.json({ error: 'student_id is required' }, { status: 400 })
    if (!lesson_id) return NextResponse.json({ consumed: false, reason: 'attendance_managed' })
    const { data: usage, error } = await supabase.from('attendance_ticket_usage')
      .select('state,ticket_id').eq('lesson_id', lesson_id).eq('student_id', student_id).maybeSingle()
    if (error) throw error
    let renewal = null
    if (usage?.state === 'charged' && usage.ticket_id) {
      const { data, error: renewalError } = await supabase.from('attendance_ticket_renewals')
        .select('payment_id').eq('source_ticket_id', usage.ticket_id).maybeSingle()
      if (renewalError) throw renewalError
      renewal = data
    }
    return NextResponse.json({ consumed: usage?.state === 'charged', reason: usage?.state ?? 'not_recorded', cardCompleted: !!renewal, pendingPaymentId: renewal?.payment_id ?? null }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch {
    return NextResponse.json({ error: 'チケットの処理結果を確認できませんでした。画面を再読み込みしてください。' }, { status: 500 })
  }
}
