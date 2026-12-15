import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { crearRequestId, formatoFechaUtc, renderOutageHtml } from '@/lib/outage-html'

const PUBLIC_ROUTES = ['/login', '/guia-evaluador', '/manifest.webmanifest', '/sw.js']
const OUTAGE_CACHE_MS = 30_000
const OUTAGE_TIMEOUT_MS = 2_500

let outageCache: { active: boolean; expiresAt: number } | null = null

function isLocalHost(hostname: string): boolean {
  return process.env.NODE_ENV === 'development'
    || hostname === 'localhost'
    || hostname === '127.0.0.1'
    || hostname.startsWith('192.168.')
}

async function isOutageActive(): Promise<boolean> {
  const now = Date.now()
  if (outageCache && now < outageCache.expiresAt) return outageCache.active

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anonKey) return false

  try {
    const res = await fetch(
      `${url}/rest/v1/system_settings?id=eq.maintenance_mode&select=value,maintenance_variant`,
      {
        headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
        cache: 'no-store',
        signal: AbortSignal.timeout(OUTAGE_TIMEOUT_MS),
      },
    )
    if (!res.ok) return outageCache?.active ?? false
    const rows = (await res.json()) as { value?: unknown; maintenance_variant?: string | null }[]
    const row = rows[0]
    const active = (row?.value === true || row?.value === 'true') && row?.maintenance_variant === 'outage'
    outageCache = { active, expiresAt: now + OUTAGE_CACHE_MS }
    return active
  } catch {
    return outageCache?.active ?? false
  }
}

export async function proxy(request: NextRequest) {
  const { pathname, hostname } = request.nextUrl

  // El Service Worker y el manifest deben seguir accesibles para limpiar caché o actualizarse.
  if (pathname === '/sw.js' || pathname === '/manifest.webmanifest') {
    return NextResponse.next()
  }

  // En producción, si la pantalla 503 está activa, responde 503 real antes de cargar la app.
  if (!isLocalHost(hostname) && (await isOutageActive())) {
    const ahora = new Date()
    const requestId = crearRequestId(ahora)
    const commonHeaders = {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'Retry-After': '300',
      'x-request-id': requestId,
    }
    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        { error: 'SERVICE_UNAVAILABLE', code: 'DEPLOYMENT_UNAVAILABLE', id: requestId },
        { status: 503, headers: commonHeaders },
      )
    }
    return new NextResponse(renderOutageHtml(requestId, formatoFechaUtc(ahora)), {
      status: 503,
      headers: { ...commonHeaders, 'Content-Type': 'text/html; charset=utf-8' },
    })
  }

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
