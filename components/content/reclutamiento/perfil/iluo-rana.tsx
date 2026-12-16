"use client"

import { useContext, useState } from "react"
import { createPortal } from "react-dom"
import { FrogMascotLazy } from "@/components/ui/ai-agent-mascot-lazy"
import { Button } from "@/components/ui/button"
import { HeaderSearchSlot } from "@/components/ui/header-search"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { INFO_NIVEL, NIVELES_ILUO } from "@/lib/reclutamiento/perfil"
import { cn } from "@/lib/utils"

// Lo que cambia en el día a día con cada nivel (INFO_NIVEL.resumen es largo para el aviso).
const RESUMEN = {
  I: ": observa, aún no ejecuta solo",
  L: ": ejecuta con visto bueno del Coordinador",
  U: ": ejecuta de principio a fin sin autorización",
  O: ": domina el proceso y capacita al equipo",
} as const

/**
 * Rana del header en Perfil (Reclutamiento): con su globo "¿ILUO?" abre un aviso que sale de ella
 * y explica la matriz. Usa el lugar del header de la búsqueda de la página.
 */
export function IluoRana() {
  const slot = useContext(HeaderSearchSlot)
  const [open, setOpen] = useState(false)
  if (!slot) return null

  return createPortal(
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="sm" aria-label="¿Qué es ILUO?" // Abierto se ve seleccionado, igual que Pregúntale con el asistente.
          className={cn("shrink-0 gap-2 px-1.5", open && "ui-seleccion")}>
          <FrogMascotLazy state={open ? "done" : "idle"} tamano="chica" showTag={false} followPointer />
          <span aria-hidden="true" className="globo-iluo">¿ILUO?</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent side="bottom" align="end" sideOffset={8} className="globo-desde-rana w-80">
        <h2 className="text-label-sm text-foreground">¿Qué es ILUO?</h2>
        <p className="mt-1.5 text-body-sm text-muted-foreground">
          Es la escala con la que se mide qué tan bien domina cada analista cada proceso de reclutamiento.
          Su nivel decide si puede hacer el proceso solo o necesita autorización del Coordinador.
        </p>
        <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2.5 gap-y-1.5 text-body-sm">
          {NIVELES_ILUO.map(nivel => (
            <div key={nivel} className="contents">
              <dt className="font-medium text-foreground tabular-nums">{nivel}</dt>
              <dd className="text-muted-foreground"><span className="text-foreground">{INFO_NIVEL[nivel].nombre}</span>{RESUMEN[nivel]}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-body-sm text-muted-foreground">
          En reclutamiento sirve para el onboarding 30‑60‑90: cada proceso tiene un nivel meta a los 30, 60 y 90 días,
          y la matriz muestra el avance y en qué procesos ya trabaja sin autorización.
        </p>
        <div className="mt-3 flex justify-end">
          <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>Entendido</Button>
        </div>
      </PopoverContent>
    </Popover>,
    slot,
  )
}
