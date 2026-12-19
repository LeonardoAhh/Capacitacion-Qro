import { readFileSync } from "node:fs"

/**
 * Marca de esta publicación: el TIMESTAMP que `npm run build` escribe en public/sw.js
 * (scripts/update-sw-version.js) justo antes de compilar. Cada sesión la reporta (Ajustes › Usuarios)
 * y se compara con la de sw.js publicado para saber quién no ha actualizado.
 */
function versionPublicada() {
  try {
    return readFileSync(new URL("./public/sw.js", import.meta.url), "utf8").match(/^\/\/ TIMESTAMP: (.+)$/m)?.[1]?.trim() ?? ""
  } catch {
    return ""
  }
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: {
    NEXT_PUBLIC_VERSION_APP: versionPublicada(),
  },
  images: {
    unoptimized: true,
  },
  turbopack: {},
  experimental: {
    turbopackFileSystemCacheForBuild: true,
    optimizePackageImports: [
      "lucide-react",
      "lucide",
      "framer-motion",
      "date-fns",
      "@tanstack/react-table",
    ],
  },
  async headers() {
    // Defensive defaults. CSP is intentionally not set here because the app
    // bootstraps theme/color-scheme via an inline <script dangerouslySetInnerHTML>
    // in app/layout.tsx, which would require either 'unsafe-inline' or a nonce —
    // defer until the layout is refactored.
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            // camera=(self) en todo el sitio: la política se fija al cargar la primera página y no
            // cambia al navegar dentro de la app (PWA), así que una excepción por ruta no alcanza
            // para Walk Capture. Solo el propio sitio, y siempre tras el permiso del navegador.
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(), geolocation=(), interest-cohort=()",
          },
        ],
      },
    ]
  },

  async redirects() {
    return [
      // La raíz no tiene página: la entrada lleva al último espacio usado (sin sesión, el proxy manda a /login).
      {
        source: "/",
        destination: "/auth/redirect",
        permanent: false,
      },
      // Ajustes ahora es un modal: el enlace viejo lleva al inicio con el modal abierto.
      {
        source: "/ajustes",
        destination: "/auth/redirect?ajustes",
        permanent: true,
      },
      {
        source: "/capacitacion/:path*",
        destination: "/plantilla/:path*",
        permanent: true,
      },
      // Nuevos Empleados se unió a Plantilla: sus enlaces llevan ahí, con el filtro de nuevos ingresos.
      {
        source: "/ingresos",
        destination: "/rh/empleados?filtro=nuevos-ingresos",
        permanent: true,
      },
      {
        source: "/ingresos/compartir-pendientes",
        destination: "/plantilla?seccion=compartir-pendientes",
        permanent: true,
      },
      // Cargar cursos y Pendientes son apartados de la sidebar de Plantilla.
      {
        source: "/plantilla/cargar-cursos",
        destination: "/plantilla?seccion=cargar-cursos",
        permanent: true,
      },
      {
        source: "/plantilla/compartir-pendientes",
        destination: "/plantilla?seccion=compartir-pendientes",
        permanent: true,
      },
      // Pantallas que pasaron al espacio Recursos Humanos (/rh): favoritos y avisos push ya enviados.
      { source: "/inicio", destination: "/rh/dashboard", permanent: true },
      { source: "/ehs/indicadores", destination: "/rh/dashboard", permanent: true },
      { source: "/cumpleanos", destination: "/rh/cumpleanos", permanent: true },
      { source: "/ehs/lockers/:path*", destination: "/rh/lockers/:path*", permanent: true },
      { source: "/reclutamiento/reporte/:path*", destination: "/rh/reporte-diario/:path*", permanent: true },
      { source: "/reclutamiento/ausencias", destination: "/rh/vacaciones", permanent: true },
      { source: "/reclutamiento/indicadores", destination: "/rh/indicadores-rys", permanent: true },
      { source: "/reclutamiento/motivos-baja", destination: "/rh/motivos-baja", permanent: true },
      { source: "/reclutamiento/tabulador", destination: "/rh/tabulador", permanent: true },
      {
        source: "/desempeño",
        destination: "/desempeno",
        permanent: false,
      },
    ]
  },
}

export default nextConfig
