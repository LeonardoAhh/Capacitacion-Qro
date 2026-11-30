/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
  },
  turbopack: {},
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
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
          },
        ],
      },
      // Walk Capture usa la cámara en vivo: solo esta ruta la permite y solo para el propio sitio.
      // Va después de la regla general porque, con la misma cabecera, gana la última.
      {
        source: "/ehs/recorrido",
        headers: [
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(), geolocation=(), interest-cohort=()",
          },
        ],
      },
    ]
  },

  async redirects() {
    return [
      {
        source: "/capacitacion/:path*",
        destination: "/plantilla/:path*",
        permanent: true,
      },
      // Nuevos Empleados se unió a Plantilla: sus enlaces llevan ahí, con el filtro de nuevos ingresos.
      {
        source: "/ingresos",
        destination: "/plantilla?filtro=nuevos-ingresos",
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
      {
        source: "/desempeño",
        destination: "/desempeno",
        permanent: false,
      },
    ]
  },
}

export default nextConfig
