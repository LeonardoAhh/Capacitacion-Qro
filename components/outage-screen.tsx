"use client"

import { useId, useState } from "react"
import { Card } from "@/components/ui/card"

function crearReferencia(): { id: string; fecha: string } {
  const ahora = new Date()
  const hex = Math.floor(Math.random() * 0xffff_ffff).toString(16).padStart(8, "0")
  const hora = ahora.toISOString().replace("T", " ").slice(0, 19) + " UTC"
  return { id: `iad1::${hex}-${ahora.getTime().toString(36)}`, fecha: hora }
}

/**
 * Pantalla de indisponibilidad de servicio (503): aspecto neutro de falla de infraestructura,
 * sin identidad visual de la app ni cuenta regresiva.
 */
export function OutageScreen() {
  const id = useId()
  const [ref] = useState(crearReferencia)

  return (
    <main
      lang="en"
      data-layout="full"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-description`}
      className="workspace-shell min-h-dvh overflow-y-auto bg-background text-foreground"
    >
      <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center gap-6 px-6 py-12 md:min-h-0">
        <div className="space-y-3">
          <p className="font-mono text-body-sm text-muted-foreground">503 · SERVICE_UNAVAILABLE</p>
          <h1 id={`${id}-title`} className="text-balance text-heading-lg text-foreground sm:text-heading-xl">
            Service Unavailable
          </h1>
          <p id={`${id}-description`} className="text-pretty text-body-md text-muted-foreground">
            The application server is temporarily unable to handle your request. Please try again later.
          </p>
        </div>

        <Card asChild className="overflow-hidden">
          <dl className="divide-y divide-border text-body-sm">
            <div className="flex items-center justify-between gap-4 px-(--card-padding) py-3">
              <dt className="text-muted-foreground">Status</dt>
              <dd className="font-mono text-foreground">503 Service Unavailable</dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-(--card-padding) py-3">
              <dt className="text-muted-foreground">Code</dt>
              <dd className="font-mono text-foreground">DEPLOYMENT_UNAVAILABLE</dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-(--card-padding) py-3">
              <dt className="text-muted-foreground">ID</dt>
              <dd className="truncate font-mono text-foreground">{ref.id}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-(--card-padding) py-3">
              <dt className="text-muted-foreground">Timestamp</dt>
              <dd className="font-mono text-foreground">{ref.fecha}</dd>
            </div>
          </dl>
        </Card>
      </div>
    </main>
  )
}
