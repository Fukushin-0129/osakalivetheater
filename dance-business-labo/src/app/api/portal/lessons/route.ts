import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedPortalStudent } from '@/lib/portal/auth'
import { splitTicketCards, activeLessonTickets } from '@/lib/ticket-cards'
import { sendNotificationEmail } from '@/lib/email'

// APIから返るタイムスタンプは常にJSTの日時として扱う（UTC変換しない）
function formatJST(s: string): string {
  const clean = s.slice(0, 16).replace(' ', 'T')
  const [datePart, timePart] = clean.split('T')
  const [y, m, d] = datePart.split('-').map(Number)
  const [h, min] = (timePart ?? '00:00').split(':').map(Number)
  const date = new Date(y, m - 1, d, h, min)
  return date.toLocaleString('ja-JP', { year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' })
}

export async function GET() {
  const { student, admin } = await getAuthenticatedPortalStudent()
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!student) return NextResponse.json({ error: 'Student not found' }, { status: 403 })

  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' })
  const ticketSummary = (async () => {
    const [tickets, payments] = await Promise.all([
      admin.from('student_tickets').select('id, student_id, purchased_at, created_at, expires_at, total_count, used_count').eq('student_id', student.id),
      admin.from('student_payments').select('reference_id, status').eq('student_id', student.id).eq('payment_type', 'ticket_purchase'),
    ])
    if (tickets.error || payments.error) return null
    const groups = splitTicketCards(tickets.data ?? [], payments.data ?? [], today)
    return { remaining: activeLessonTickets(groups.current, today).reduce((sum, card) => sum + Math.max(0, card.total_count - (card.used_count ?? 0)), 0) }
  })()
  const now = new Date().toISOString()
  const [{ data: lessons, error: lessonsError }, { data: reservations, error: reservationsError }] = await Promise.all([
    admin.from('lessons')
      .select('id, title, scheduled_at, location, max_capacity, lesson_types(name, duration_minutes)')
      .gte('scheduled_at', now)
      .order('scheduled_at')
      .limit(50),
    admin.from('student_reservations')
      .select('lesson_id')
      .eq('student_id', student.id),
  ])

  if (lessonsError || reservationsError) {
    console.error('Failed to load portal lessons:', lessonsError || reservationsError)
    return NextResponse.json({ error: 'Failed to load lessons' }, { status: 500 })
  }

  const lessonIds = (lessons ?? []).map((lesson) => lesson.id)
  const [{ data: reservationCounts, error: reservationCountsError }, { data: attendanceCounts, error: attendanceCountsError }] = lessonIds.length
    ? await Promise.all([
        admin.from('student_reservations').select('lesson_id, student_id').in('lesson_id', lessonIds),
        admin.from('attendance').select('lesson_id, student_id, status').in('lesson_id', lessonIds).in('status', ['present', 'late']),
      ])
    : [{ data: [], error: null }, { data: [], error: null }]

  if (reservationCountsError || attendanceCountsError) {
    console.error('Failed to load reservation counts:', reservationCountsError || attendanceCountsError)
    return NextResponse.json({ error: 'Failed to load lessons' }, { status: 500 })
  }

  const reservedIds = new Set((reservations ?? []).map((reservation) => reservation.lesson_id))
  const studentsByLesson = new Map<string, Set<string>>()
  for (const reservation of reservationCounts ?? []) {
    const students = studentsByLesson.get(reservation.lesson_id) ?? new Set<string>()
    students.add(reservation.student_id)
    studentsByLesson.set(reservation.lesson_id, students)
  }
  for (const attendance of attendanceCounts ?? []) {
    const students = studentsByLesson.get(attendance.lesson_id) ?? new Set<string>()
    students.add(attendance.student_id)
    studentsByLesson.set(attendance.lesson_id, students)
  }

  return NextResponse.json({
    ticket_summary: await ticketSummary,
    lessons: (lessons ?? []).map((lesson) => ({
      ...lesson,
      is_reserved: reservedIds.has(lesson.id),
      enrolled_count: studentsByLesson.get(lesson.id)?.size ?? 0,
    })),
  })
}

export async function POST(request: NextRequest) {
  const { student, admin } = await getAuthenticatedPortalStudent()
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!student) return NextResponse.json({ error: 'Student not found' }, { status: 403 })

  const body = await request.json().catch(() => null)
  const lessonId = body?.lesson_id
  const note = typeof body?.note === 'string' ? body.note.trim().slice(0, 500) : ''
  if (typeof lessonId !== 'string' || !lessonId) {
    return NextResponse.json({ error: 'lesson_id is required' }, { status: 400 })
  }

  const { data, error } = await admin.rpc('create_student_lesson_reservation', {
    p_student_id: student.id,
    p_lesson_id: lessonId,
  })

  if (error) {
    if (error.message.includes('ALREADY_RESERVED') || error.code === '23505') {
      return NextResponse.json({ error: 'すでに予約済みです' }, { status: 409 })
    }
    if (error.message.includes('LESSON_FULL')) {
      return NextResponse.json({ error: 'このレッスンは満席です' }, { status: 409 })
    }
    if (error.message.includes('LESSON_NOT_FOUND')) {
      return NextResponse.json({ error: 'レッスンが見つからないか、受付期間外です' }, { status: 404 })
    }
    if (error.code === '22P02') return NextResponse.json({ error: 'レッスンを指定できませんでした' }, { status: 400 })
    console.error('Failed to reserve lesson:', error)
    return NextResponse.json({ error: '予約に失敗しました' }, { status: 500 })
  }

  if (note) {
    await admin.from('student_reservations').update({ note }).eq('student_id', student.id).eq('lesson_id', lessonId)
  }

  const { data: lesson } = await admin.from('lessons').select('title, scheduled_at').eq('id', lessonId).maybeSingle()
  if (lesson) {
    void sendNotificationEmail(
      `【予約】${student.name}さんがレッスンを予約しました`,
      `${student.name}さんが以下のレッスンを予約しました。\n\nレッスン: ${lesson.title}\n日時: ${formatJST(lesson.scheduled_at)}${note ? `\n事情・ご要望: ${note}` : ''}`
    )
  }

  return NextResponse.json({ reservation: data }, { status: 201 })
}

export async function DELETE(request: NextRequest) {
  const { student, admin } = await getAuthenticatedPortalStudent()
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!student) return NextResponse.json({ error: 'Student not found' }, { status: 403 })

  const lessonId = request.nextUrl.searchParams.get('lesson_id')
  if (!lessonId) return NextResponse.json({ error: 'lesson_id is required' }, { status: 400 })
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(lessonId)) {
    return NextResponse.json({ error: 'lesson_id is invalid' }, { status: 400 })
  }

  const body = await request.json().catch(() => null)
  const note = typeof body?.note === 'string' ? body.note.trim().slice(0, 500) : ''

  const { error } = await admin.rpc('cancel_student_lesson_reservation', {
    p_student_id: student.id,
    p_lesson_id: lessonId,
  })

  if (error) {
    if (error.message.includes('LESSON_NOT_CANCELLABLE')) {
      return NextResponse.json({ error: '開始後のレッスンはキャンセルできません' }, { status: 409 })
    }
    console.error('Failed to cancel lesson reservation:', error)
    return NextResponse.json({ error: '予約のキャンセルに失敗しました' }, { status: 500 })
  }

  const { data: lesson } = await admin.from('lessons').select('title, scheduled_at').eq('id', lessonId).maybeSingle()
  if (lesson) {
    void sendNotificationEmail(
      `【キャンセル】${student.name}さんがレッスン予約をキャンセルしました`,
      `${student.name}さんが以下のレッスンの予約をキャンセルしました。\n\nレッスン: ${lesson.title}\n日時: ${formatJST(lesson.scheduled_at)}${note ? `\n事情・ご要望: ${note}` : ''}`
    )
  }

  return NextResponse.json({ success: true })
}
