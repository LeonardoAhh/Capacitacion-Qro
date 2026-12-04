"use client"

import { useEffect, useRef, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { ChartColumn, ChevronDown, ListChecks, MessageCircleQuestion, Sunrise, type LucideIcon } from "lucide-react"
import { useAppReducedMotion } from "@/components/app-transition"
import { Button } from "@/components/ui/button"
import type { FrogMascotState } from "@/components/ui/ai-agent-mascot"
import { FrogMascotLazy } from "@/components/ui/ai-agent-mascot-lazy"
import type { Novedad } from "@/lib/changelog"
import { cn } from "@/lib/utils"

const NOMBRE = "라흐"
/** Ícono de cada función, en el orden de la novedad. */
const ICONOS: readonly LucideIcon[] = [MessageCircleQuestion, ChartColumn, Sunrise, ListChecks]
/** Cuánto dura la rana celebrando al abrir o al elegir una función. */
const CELEBRACION_MS = 1800

/**
 * Presentación de la novedad del asistente: la rana a un lado (saluda al abrir, sigue el puntero
 * con la mirada y celebra al elegir) y sus funciones como filas que se abren. Cada una trae una
 * pregunta de ejemplo que se manda al asistente con un clic.
 */
export function NovedadAsistente({ novedad, puedeProbar, onProbar }: {
  novedad: Novedad
  /** Sin asistente para este rol, no se ofrece probar. */
  puedeProbar: boolean
  onProbar: (consulta?: string) => void
}) {
  const reduced = useAppReducedMotion()
  const [abierta, setAbierta] = useState(0)
  const [estado, setEstado] = useState<FrogMascotState>("done")
  const timer = useRef<number | null>(null)

  const celebrar = () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    setEstado("done")
    timer.current = window.setTimeout(() => setEstado("idle"), CELEBRACION_MS)
  }

  // Saludo al abrir la novedad.
  useEffect(() => {
    timer.current = window.setTimeout(() => setEstado("idle"), CELEBRACION_MS)
    return () => { if (timer.current !== null) window.clearTimeout(timer.current) }
  }, [])

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 bg-card sm:h-[19rem] sm:flex-none sm:grid-cols-[12.5rem_minmax(0,1fr)]">
      <div className="flex items-center gap-3 border-b border-border px-4 py-3 sm:flex-col sm:justify-center sm:gap-2 sm:border-b-0 sm:border-r sm:px-3 sm:py-4 sm:text-center">
        <motion.div
          initial={reduced ? false : { scale: 0.6, y: 12, opacity: 0 }}
          animate={{ scale: 1, y: 0, opacity: 1 }}
          transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 320, damping: 18, delay: 0.1 }}
          // La rana mide 96px y se encoge con su contenedor: 64px en el teléfono.
          className="w-16 shrink-0 sm:w-24"
        >
          <FrogMascotLazy state={estado} size={96} name={NOMBRE} showTag={false} followPointer />
        </motion.div>
        <div className="min-w-0 space-y-0.5">
          <p className="text-label-sm text-foreground">Hola, soy {NOMBRE}</p>
          <p className="text-body-sm text-muted-foreground">Toca una función para ver un ejemplo.</p>
        </div>
      </div>

      <ul className="min-h-0 space-y-1.5 overflow-y-auto px-4 py-3 sm:px-5 sm:py-4" aria-label="Funciones del asistente">
        {novedad.cambios.map((cambio, i) => {
          const Icono = ICONOS[i % ICONOS.length]
          const activa = abierta === i
          const panel = `novedad-asistente-${i}`
          return (
            <motion.li
              key={cambio.texto}
              initial={reduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={reduced ? { duration: 0 } : { duration: 0.22, ease: [0.22, 1, 0.36, 1], delay: 0.15 + i * 0.06 }}
              className={cn(
                "rounded-md border transition-colors duration-(--motion-fast-duration)",
                activa ? "border-input bg-background" : "border-border hover:border-input",
              )}
            >
              <button
                type="button"
                aria-expanded={activa}
                aria-controls={panel}
                onClick={() => { setAbierta(activa ? -1 : i); if (!activa) celebrar() }}
                className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left"
              >
                <span className={cn(
                  "grid size-8 shrink-0 place-items-center rounded-md transition-colors duration-(--motion-fast-duration)",
                  activa ? "bg-primary text-primary-foreground" : "bg-muted text-primary-text",
                )}>
                  <Icono className="size-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1 text-label-sm text-foreground">{cambio.titulo ?? cambio.texto}</span>
                <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform duration-(--motion-fast-duration)", activa && "rotate-180")} aria-hidden="true" />
              </button>
              <AnimatePresence initial={false}>
                {activa && (
                  <motion.div
                    id={panel}
                    initial={reduced ? false : { height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
                    transition={{ duration: reduced ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="overflow-hidden"
                  >
                    <div className="space-y-2 px-3 pb-3 pl-14">
                      <p className="text-body-sm text-muted-foreground">{cambio.texto}</p>
                      {cambio.prueba && puedeProbar && (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-muted px-2 py-1 text-body-sm text-foreground">«{cambio.prueba}»</span>
                          <Button type="button" size="sm" onClick={() => onProbar(cambio.prueba)}>Preguntarle</Button>
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.li>
          )
        })}
      </ul>
    </div>
  )
}
