import { getAuthenticatedPortalStudent } from '@/lib/portal/auth'

export async function POST(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return Response.json({ error: 'Forbidden' }, { status: 403 })
  }
  const { student, admin } = await getAuthenticatedPortalStudent()
  if (!student || !admin) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json().catch(() => null)
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  if (body?.studentId !== student.id || !uuid.test(body?.id ?? '') || !uuid.test(body?.revision ?? '')) {
    return Response.json({ error: 'Invalid record' }, { status: 400 })
  }
  // Match the displayed revision so a concurrent teacher edit stays unread.
  const { error } = await admin.from('student_records')
    .update({ portal_read_at: new Date().toISOString() })
    .eq('id', body.id).eq('student_id', student.id)
    .eq('portal_revision', body.revision).is('portal_read_at', null)
  if (error) return Response.json({ error: 'Failed to mark record read' }, { status: 500 })
  return Response.json({ ok: true })
}
