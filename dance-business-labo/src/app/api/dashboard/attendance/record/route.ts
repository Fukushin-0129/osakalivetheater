import { createClient } from '@/lib/supabase/server'
import { requireStaff } from '@/lib/supabase/require-staff'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const denied = await requireStaff(supabase)
    if (denied) return denied
    const body = await req.json()
    const { lesson_id, student_id, status } = body
    if (!lesson_id || !student_id || !['present','late','absent','excused','reserved','substituted'].includes(status)) {
      return NextResponse.json({ error: 'レッスン・生徒・出席状況を確認してください。' }, { status: 400 })
    }
    if (Object.hasOwn(body, 'participation_type') && !['regular', 'trial'].includes(body.participation_type)) {
      return NextResponse.json({ error: '参加区分を確認してください。' }, { status: 400 })
    }
    // One statement: the DB trigger settles tickets or rolls the whole write back.
    const { data, error } = await supabase.from('attendance').upsert({
      lesson_id, student_id, status,
      ...(Object.hasOwn(body, 'participation_type') ? { participation_type: body.participation_type } : {}),
      ...(Object.hasOwn(body, 'notes') ? { notes: body.notes || null } : {}),
    }, { onConflict: 'lesson_id,student_id' }).select().single()
    if (error) throw error
    return NextResponse.json({ data, paymentProcessed: data.ticket_used, message: '出席を保存しました。チケット対象の場合は同時に反映されています。' }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    const detail = error instanceof Error ? error.message : (error as { message?: string })?.message
    return NextResponse.json({ error: detail || '出席とチケットを保存できませんでした。変更は反映していません。' }, { status: 500 })
  }
}
