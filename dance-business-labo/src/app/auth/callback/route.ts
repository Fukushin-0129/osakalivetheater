import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const requested = searchParams.get('next') ?? '/'
  const next = requested.startsWith('/') && !requested.startsWith('//') && !requested.includes('\\') ? requested : '/'

  if (code) {
    const supabase = await createClient()
    await supabase.auth.exchangeCodeForSession(code)
  }

  const destination = new URL(`${origin}${next}`)
  if (code && /^\/enroll\/[0-9a-f]{64}$/.test(destination.pathname)) destination.searchParams.set('account', 'confirmed')
  return NextResponse.redirect(destination)
}

