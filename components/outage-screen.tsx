"use client"

import { useEffect, useId, useState } from "react"
import { crearRequestId, formatoFechaUtc } from "@/lib/outage-html"

/**
 * Respaldo en cliente (pestañas ya abiertas cuando se activa vía Realtime) y vista previa en Ajustes.
 * Replica la estética neutra del HTML estático 503 (proxy.ts): fuente del sistema, monoespaciada,
 * colores planos dependientes del dispositivo y sin marca ni tokens de Planta.
 */
export function OutageScreen({ preview = false }: { preview?: boolean }) {
  const id = useId()
  const [ref] = useState(() => {
    const ahora = new Date()
    return { id: crearRequestId(ahora), fecha: formatoFechaUtc(ahora) }
  })

  // En vivo (pestaña ya abierta), cambia título y oculta el favicon de la app.
  useEffect(() => {
    if (preview) return
    const prevTitle = document.title
    document.title = "503: SERVICE_UNAVAILABLE"
    const icons = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]'))
    const prevHrefs = icons.map(link => link.getAttribute("href"))
    const blank = document.createElement("link")
    blank.rel = "icon"
    blank.href = "data:,"
    icons.forEach(link => { link.href = "data:," })
    if (!icons.length) document.head.appendChild(blank)
    return () => {
      document.title = prevTitle
      icons.forEach((link, idx) => {
        const href = prevHrefs[idx]
        if (href) link.setAttribute("href", href)
        else link.removeAttribute("href")
      })
      if (!icons.length) blank.remove()
    }
  }, [preview])

  return (
    <main
      lang="en"
      data-layout="full"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-description`}
      style={{ fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' }}
      className="workspace-shell min-h-dvh overflow-y-auto bg-[#ffffff] text-[#171717] dark:bg-[#0a0a0a] dark:text-[#ededed]"
    >
      <div className="mx-auto flex min-h-dvh w-full max-w-[34rem] flex-col justify-center gap-6 px-6 py-12 md:min-h-0">
        <div className="space-y-3">
          <p className="font-mono text-[0.8125rem] leading-5 text-[#525252] dark:text-[#a3a3a3]">
            503 · SERVICE_UNAVAILABLE
          </p>
          <h1 id={`${id}-title`} className="text-[1.75rem] font-semibold leading-9 tracking-[-0.02em]">
            Service Unavailable
          </h1>
          <p id={`${id}-description`} className="text-[0.9375rem] leading-[1.45rem] text-[#525252] dark:text-[#a3a3a3]">
            The application server is temporarily unable to handle your request. Please try again later.
          </p>
        </div>

        <dl className="divide-y divide-[#e5e5e5] overflow-hidden rounded-xl border border-[#e5e5e5] bg-[#fafafa] text-[0.8125rem] leading-5 dark:divide-[#262626] dark:border-[#262626] dark:bg-[#111111]">
          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <dt className="text-[#525252] dark:text-[#a3a3a3]">Status</dt>
            <dd className="font-mono">503 Service Unavailable</dd>
          </div>
          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <dt className="text-[#525252] dark:text-[#a3a3a3]">Code</dt>
            <dd className="font-mono">DEPLOYMENT_UNAVAILABLE</dd>
          </div>
          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <dt className="text-[#525252] dark:text-[#a3a3a3]">ID</dt>
            <dd className="truncate font-mono">{ref.id}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <dt className="text-[#525252] dark:text-[#a3a3a3]">Timestamp</dt>
            <dd className="font-mono">{ref.fecha}</dd>
          </div>
        </dl>
      </div>
    </main>
  )
}
