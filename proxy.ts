import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

const PUBLIC_ROUTES = ['/login', '/guia-evaluador', '/manifest.webmanifest', '/sw.js']

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Cada ruta de /api valida su propia sesión o secreto (webhook de Supabase, crons de Vercel).
  if (pathname.startsWith('/api/')) return NextResponse.next()

  // Rutas públicas — dejar pasar siempre
  if (PUBLIC_ROUTES.some(r => pathname.startsWith(r))) {
    return NextResponse.next()
  }

  const response = NextResponse.next()

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options)
          })
        },
      },
    },
  )

  // getClaims verifica la firma del token aquí mismo; solo consulta a Supabase si el proyecto firma
  // con la llave antigua (HS256). getUser consultaba en cada página y cada precarga.
  const { data } = await supabase.auth.getClaims()

  // Sin sesión → redirigir a login
  if (!data?.claims) {
    // Tras iniciar sesión se pasa por /auth/redirect, sin volver a la ruta original.
    return NextResponse.redirect(new URL('/login', request.url))
  }

  return response
}

export const config = {
  matcher: [
    /*
     * Aplica a todas las rutas excepto:
     * - _next/static, _next/image (assets de Next.js)
     * - favicon.ico
     * - archivos con extensión (imágenes, fuentes, etc.)
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|webmanifest)$).*)',
  ],
}
