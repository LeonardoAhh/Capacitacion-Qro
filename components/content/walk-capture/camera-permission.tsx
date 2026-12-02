"use client"

import type { ReactNode } from "react"
import { Camera, CameraOff, ChevronLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"

export type VistaPermiso = "explicar" | "denegado" | "no-disponible"

const PASOS_PERMISO: ReactNode[] = [
  <>Abre los permisos del sitio: toca el ícono junto a la dirección o, en la app instalada, los <strong className="font-medium text-foreground">Ajustes</strong> del teléfono.</>,
  <>En <strong className="font-medium text-foreground">Cámara</strong>, elige <strong className="font-medium text-foreground">Permitir</strong>.</>,
  <>Regresa aquí y toca <strong className="font-medium text-foreground">Volver a intentar</strong>.</>,
]

const VISTAS = {
  explicar: {
    icono: Camera,
    titulo: "Permite el uso de la cámara",
    texto: "Así tomas varias fotos seguidas sin salir del recorrido. La cámara solo se enciende mientras esta pantalla está abierta.",
    principal: "Continuar y abrir cámara",
  },
  denegado: {
    icono: CameraOff,
    titulo: "No hay acceso a la cámara",
    texto: "El navegador bloqueó la cámara para este sitio. Puedes activarla o usar la cámara del teléfono; las fotos se guardan igual.",
    principal: "Volver a intentar",
  },
  "no-disponible": {
    icono: CameraOff,
    titulo: "Este navegador no abre la cámara aquí",
    texto: "Usa la cámara del teléfono; las fotos se guardan igual en el recorrido.",
    principal: null,
  },
} as const

/**
 * Antes de pedir la cámara (explicar), cuando el permiso está bloqueado (denegado, con los
 * pasos para activarlo) o sin soporte. Siempre queda la cámara nativa del teléfono como salida.
 */
export function CameraPermission({ vista, onPrimary, onFallback, onClose }: {
  vista: VistaPermiso
  /** Continuar (explicar) o Volver a intentar (denegado). */
  onPrimary: () => void
  onFallback: () => void
  onClose: () => void
}) {
  const { icono: Icono, titulo, texto, principal } = VISTAS[vista]
  return <div className="grid min-h-0 grid-rows-[auto_minmax(0,1fr)_auto] bg-background text-foreground">
    <div className="px-4 safe-top-content">
      <Button type="button" variant="ghost" size="sm" onClick={onClose}>
        <ChevronLeft aria-hidden="true" />Volver
      </Button>
    </div>

    <div className="overflow-y-auto px-4 py-6">
      <div className="mx-auto grid max-w-sm justify-items-center gap-3 text-center">
        <span aria-hidden="true" className="grid size-12 place-items-center rounded-md border border-border bg-muted/40 text-foreground">
          <Icono className="size-6" />
        </span>
        <h2 className="text-heading-lg text-foreground">{titulo}</h2>
        <p className="text-body-md text-muted-foreground">{texto}</p>
        {vista === "denegado" && <Card asChild className="mt-3 w-full p-(--card-padding) text-left"><section aria-labelledby="camara-pasos">
          <h3 id="camara-pasos" className="text-label-sm text-foreground">Cómo activarla</h3>
          <ol className="mt-3 grid gap-3">
            {PASOS_PERMISO.map((paso, index) => <li key={index} className="flex gap-3 text-body-md text-muted-foreground">
              <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-md bg-foreground text-body-sm text-background tabular-nums">{index + 1}</span>
              <span>{paso}</span>
            </li>)}
          </ol>
        </section></Card>}
      </div>
    </div>

    <div className="mx-auto grid w-full max-w-sm gap-2 px-4 pt-3 safe-bottom-content">
      {principal && <Button type="button" className="w-full" onClick={onPrimary}>{principal}</Button>}
      <Button type="button" variant={principal ? "outline" : "default"} className="w-full" onClick={onFallback}>
        Usar la cámara del teléfono
      </Button>
    </div>
  </div>
}
