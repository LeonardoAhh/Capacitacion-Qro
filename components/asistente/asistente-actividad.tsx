"use client"

import { useEffect, useState } from "react"
import { BadgeCheck, ChevronRight } from "lucide-react"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"

/** Pasos que fueron consultas reales (sin el paso final de redactar). */
export const pasosConsultados = (steps: readonly string[]) => steps.filter(s => s !== "Preparando respuesta")

/**
 * Si tarda, una línea tranquila que acompaña la espera (nunca sugiere una falla ni pide detener):
 * cambia con los segundos y entra con un fundido.
 */
const ACOMPANAMIENTO: readonly { desde: number; texto: string }[] = [
  { desde: 20, texto: "Sigo reuniendo la información para darte una respuesta completa." },
  { desde: 8, texto: "Estoy revisando los datos con calma…" },
]
const acompanamiento = (segundos: number) => ACOMPANAMIENTO.find(item => segundos >= item.desde)?.texto

/** Mientras responde: el paso actual con su spinner y los segundos que lleva. */
export function AsistenteActividad({ steps }: { steps: readonly string[] }) {
  const [segundos, setSegundos] = useState(0)

  useEffect(() => {
    const inicio = Date.now()
    const id = window.setInterval(() => setSegundos(Math.floor((Date.now() - inicio) / 1000)), 1000)
    return () => window.clearInterval(id)
  }, [])

  return (
    <div className="w-full py-1" role="status">
      <div className="flex items-center gap-2">
        <Spinner className="size-4 shrink-0 text-primary-text" />
        <span className="min-w-0 flex-1 truncate text-body-sm font-medium text-foreground">
          {steps[steps.length - 1] ?? "Analizando tu consulta"}
        </span>
        {segundos > 0 && <span className="shrink-0 text-body-sm tabular-nums text-muted-foreground">{segundos}s</span>}
      </div>
      {acompanamiento(segundos) && (
        <p key={acompanamiento(segundos)} className="step-enter mt-1 pl-6 text-body-sm text-muted-foreground">
          {acompanamiento(segundos)}
        </p>
      )}
    </div>
  )
}

/** Ya respondida: cuántas fuentes consultó y en cuánto tiempo; al pulsarlo, cuáles. */
export function FuentesRespuesta({ pasos, segundos, abierto, onCambiar }: {
  pasos: readonly string[]
  segundos?: number
  abierto: boolean
  onCambiar: () => void
}) {
  const etiqueta = `${pasos.length} ${pasos.length === 1 ? "fuente" : "fuentes"}${segundos ? ` · ${segundos}s` : ""}`
  return (
    <button
      type="button"
      onClick={onCambiar}
      aria-expanded={abierto}
      aria-label={`${abierto ? "Ocultar" : "Ver"} las fuentes consultadas (${etiqueta})`}
      className="relative touch-target inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-body-sm tabular-nums text-muted-foreground transition-colors duration-(--motion-fast-duration) hover:bg-muted hover:text-foreground"
    >
      <span>{etiqueta}</span>
      <ChevronRight className={cn("size-3.5 transition-transform duration-(--motion-fast-duration)", abierto && "rotate-90")} aria-hidden="true" />
    </button>
  )
}

export function ListaFuentes({ pasos }: { pasos: readonly string[] }) {
  return (
    <ul className="mt-1.5 space-y-1 border-l border-border pl-3 text-body-sm text-muted-foreground">
      {pasos.map((paso, i) => (
        <li key={`${paso}-${i}`} className="flex items-center gap-2">
          <BadgeCheck className="size-3.5 shrink-0 text-success" aria-hidden="true" />
          <span className="truncate">{paso}</span>
        </li>
      ))}
    </ul>
  )
}
