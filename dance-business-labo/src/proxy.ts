import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function proxy(request: NextRequest) {
  // These handlers independently authenticate the Stripe signature or private invite token.
  if ((request.method==='POST' && request.nextUrl.pathname==='/api/webhooks/enrollment-pilot') ||
      (/^(?:\/enroll|\/api\/enroll)\/[0-9a-f]{64}$/.test(request.nextUrl.pathname) && ['GET','HEAD','POST'].includes(request.method))) {
    return NextResponse.next({request})
  }
  // Proline authenticates this POST with its dedicated callback token in the route.
  if (request.method === 'POST' && /^\/api\/integrations\/proline\/coupon-test\/[0-9a-f]{64}$/.test(request.nextUrl.pathname)) {
    return NextResponse.next({ request })
  }
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()

  if (!user && !request.nextUrl.pathname.startsWith('/login') && !request.nextUrl.pathname.startsWith('/auth') && !request.nextUrl.pathname.startsWith('/reset-password')) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
