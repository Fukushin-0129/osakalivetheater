import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireStaff } from '@/lib/supabase/require-staff'

export async function GET() {
  const supabase = await createClient()
  const denied = await requireStaff(supabase)
  if (denied) return denied
  const { data, error } = await supabase.from('transaction_categories').select('*').order('type').order('created_at').order('name')
  return error ? NextResponse.json({ error: '費目を読み込めませんでした。' }, { status: 500 }) : NextResponse.json({ data })
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const denied = await requireStaff(supabase)
  if (denied) return denied
  const body = await req.json()
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  if (!['income', 'expense'].includes(body.type) || name.length < 1 || name.length > 40) {
    return NextResponse.json({ error: '収入・支出を選び、費目名を40文字以内で入力してください。' }, { status: 400 })
  }
  const { data, error } = await supabase.from('transaction_categories').insert({ type: body.type, name }).select().single()
  if (error) return NextResponse.json({ error: error.code === '23505' ? '同じ名前の費目があります。非表示の費目も確認してください。' : '追加できませんでした。' }, { status: error.code === '23505' ? 409 : 500 })
  return NextResponse.json({ data }, { status: 201 })
}

export async function PATCH(req: NextRequest) {
  const supabase = await createClient()
  const denied = await requireStaff(supabase)
  if (denied) return denied
  const body = await req.json()
  if (typeof body.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.id)) return NextResponse.json({ error: '費目を選んでください。' }, { status: 400 })
  const { data: before, error: readError } = await supabase.from('transaction_categories').select('*').eq('id', body.id).maybeSingle()
  if (readError) return NextResponse.json({ error: '費目を確認できませんでした。' }, { status: 500 })
  if (!before) return NextResponse.json({ error: '費目が見つかりません。' }, { status: 404 })
  if (before.is_system) return NextResponse.json({ error: '標準費目は自動記録にも使うため、変更できません。' }, { status: 400 })
  const update: { name?: string; is_active?: boolean } = {}
  if (body.name !== undefined) {
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    if (!name || name.length > 40) return NextResponse.json({ error: '費目名を40文字以内で入力してください。' }, { status: 400 })
    update.name = name
  }
  if (body.is_active !== undefined) {
    if (typeof body.is_active !== 'boolean') return NextResponse.json({ error: '表示状態が正しくありません。' }, { status: 400 })
    update.is_active = body.is_active
  }
  if (!Object.keys(update).length) return NextResponse.json({ error: '変更内容がありません。' }, { status: 400 })
  const { data, error } = await supabase.from('transaction_categories').update(update).eq('id', body.id).eq('is_system', false).select().single()
  if (error) return NextResponse.json({ error: error.code === '23505' ? '同じ名前の費目があります。' : '保存できませんでした。' }, { status: error.code === '23505' ? 409 : 500 })
  return NextResponse.json({ data })
}
