"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { DESKTOP_QUERY, useMediaQuery } from "@/lib/hooks/useMediaQuery"
import { contarBandeja } from "@/lib/recorrido/bandeja"
import { SAFETY_INBOX_PATH, SAFETY_WALK_CAPTURE_PATH } from "@/lib/workspace-paths"

/** Fotos por clasificar; solo se consulta en pantallas grandes, donde se ve este aviso. */
function useFotosPorClasificar(activo: boolean) {
  const [total, setTotal] = useState<number | null>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    if (!activo) return
    let vigente = true
    contarBandeja()
      .then(n => { if (vigente) { setTotal(n); setError(false) } })
      .catch(() => { if (vigente) setError(true) })
    return () => { vigente = false }
  }, [activo])
  return { total, error }
}

/**
 * /recorrido en PC o tablet: la captura es del teléfono. Aquí se dice dónde tomar las fotos
 * y cuántas esperan en la bandeja, con el paso siguiente a un clic.
 */
export function WalkCaptureDesktopNotice() {
  const escritorio = useMediaQuery(DESKTOP_QUERY)
  const { total, error } = useFotosPorClasificar(escritorio)
  const hayFotos = (total ?? 0) > 0

  return (
    <Card asChild className="mx-auto my-8 hidden max-w-xl gap-4 p-(--card-padding) dense:gap-3 md:grid">
      <section aria-labelledby="walk-capture-telefono">
        <div className="min-w-0 space-y-1">
          <h2 id="walk-capture-telefono" className="text-heading-md text-foreground">Las fotos se toman con el teléfono</h2>
          <p className="text-body-md text-muted-foreground">
            En el recorrido abre <code className="text-code text-foreground">{SAFETY_WALK_CAPTURE_PATH}</code> en tu celular.
            Las fotos llegan a la bandeja de Safe Walk y aquí, en la PC, las conviertes en hallazgos.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="status" className="text-body-md text-foreground">
            {error ? (
              <span className="text-muted-foreground">No se pudo revisar la bandeja.</span>
            ) : total === null ? (
              <Skeleton className="h-4 w-40" aria-label="Revisando la bandeja" />
            ) : hayFotos ? (
              <><span className="text-label-sm tabular-nums">{total} {total === 1 ? "foto espera" : "fotos esperan"}</span> clasificación</>
            ) : (
              <span className="text-muted-foreground">No hay fotos por clasificar.</span>
            )}
          </div>
          <Button asChild size="sm" variant={hayFotos ? "default" : "outline"}>
            <Link href={SAFETY_INBOX_PATH}>{hayFotos ? "Clasificar fotos" : "Ir a la bandeja"}</Link>
          </Button>
        </div>
      </section>
    </Card>
  )
}
