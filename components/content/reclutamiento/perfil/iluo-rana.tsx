"use client"

import { useContext, useState } from "react"
import { createPortal } from "react-dom"
import { FrogMascotLazy } from "@/components/ui/ai-agent-mascot-lazy"
import { Button } from "@/components/ui/button"
import { HeaderSearchSlot } from "@/components/ui/header-search"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { INFO_NIVEL, NIVELES_ILUO } from "@/lib/reclutamiento/perfil"
import { cn } from "@/lib/utils"

// En palabras de todos los días; INFO_NIVEL.resumen es largo y repite términos para este aviso.
const RESUMEN = {
  I: ": mira y aprende cómo se hace.",
  L: ": ya lo hace, y el Coordinador lo revisa antes de seguir.",
  U: ": lo hace de principio a fin por su cuenta.",
  O: ": lo domina y enseña a otros.",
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
      {/* Abierto se ve seleccionado, igual que Pregúntale con el asistente. */}
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="sm" aria-label="¿Qué es ILUO?"
          className={cn("shrink-0 gap-2 px-1.5", open && "ui-seleccion")}>
          <FrogMascotLazy state={open ? "done" : "idle"} tamano="chica" showTag={false} followPointer />
          <span aria-hidden="true" className="globo-iluo">¿ILUO?</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent side="bottom" align="end" sideOffset={8} className="globo-desde-rana w-80">
        <h2 className="text-label-sm text-foreground">¿Qué es ILUO?</h2>
        <p className="mt-1.5 text-body-sm text-muted-foreground">
          Es la forma de saber qué tan bien hace su trabajo cada persona del equipo de reclutamiento.
          Tiene cuatro niveles:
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
          Sirve para seguir a quien recién entra: a los 30, 60 y 90 días debe llegar a cierto nivel en cada tarea.
        </p>
        <div className="mt-3 flex justify-end">
          <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>Entendido</Button>
        </div>
      </PopoverContent>
    </Popover>,
    slot,
  )
}
