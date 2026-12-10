"use client"

import { useEffect, useState, type ComponentType, type ReactNode } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { ArrowUpRight } from "lucide-react"
import { useAppReducedMotion } from "@/components/app-transition"
import { FrogMascotLazy } from "@/components/ui/ai-agent-mascot-lazy"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const NOMBRE_ASISTENTE = "다리오"

/** Un tema de la novedad: se reproduce como una conversación corta con 다리오 (datos de ejemplo, nada se guarda). */
export interface TemaConversado {
  id: string
  icon: ComponentType<{ className?: string }>
  titulo: string
  /** Lo que preguntaría la persona; sin pregunta, 다리오 habla primero. */
  pregunta: string | null
  respuesta: string
  /** Lo que entrega o muestra 다리오 bajo la respuesta (tarjeta, lista, botón de ejemplo). */
  entrega?: ReactNode
  /** Con consulta aparece "Probar ahora", que abre el asistente real con esa pregunta. */
  consulta?: string
}

/** Cuándo aparece cada parte de la muestra (ms). */
const TIEMPOS = { escribiendo: 450, respuesta: 1200, entrega: 1700 } as const

/**
 * Novedad en forma de conversación: a la izquierda los temas; a la derecha, el elegido se
 * reproduce como una pregunta y la respuesta de 다리오 con lo que entrega.
 */
export function NovedadConversada({ temas, etiqueta, onProbar }: {
  temas: readonly TemaConversado[]
  /** Nombre de la lista de temas para lectores de pantalla. */
  etiqueta: string
  onProbar: (consulta?: string) => void
}) {
  const reduced = useAppReducedMotion()
  const [elegida, setElegida] = useState(0)
  // Paso de la muestra: 0 pregunta, 1 escribiendo, 2 respuesta, 3 entrega.
  const [paso, setPaso] = useState(reduced ? 3 : 0)
  const funcion = temas[elegida]

  useEffect(() => {
    if (reduced) return
    const timers = [
      window.setTimeout(() => setPaso(1), TIEMPOS.escribiendo),
      window.setTimeout(() => setPaso(2), TIEMPOS.respuesta),
      window.setTimeout(() => setPaso(3), TIEMPOS.entrega),
    ]
    return () => timers.forEach(id => window.clearTimeout(id))
  }, [elegida, reduced])

  const elegir = (index: number) => {
    if (index === elegida) return
    setElegida(index)
    setPaso(reduced ? 3 : 0)
  }

  const entrar = reduced ? false : { opacity: 0, y: 6 }

  return (
    <div className="grid grid-cols-1 sm:h-full sm:min-h-0 sm:grid-cols-[12.5rem_minmax(0,1fr)]">
      <nav aria-label={etiqueta} className="border-b border-border px-3 py-3 sm:border-b-0 sm:border-r sm:py-4">
        <ul className="flex flex-wrap gap-1.5 sm:flex-col sm:gap-0.5">
          {temas.map(({ id, icon: Icon, titulo }, index) => {
            const actual = index === elegida
            return (
              <li key={id}>
                <button
                  type="button"
                  aria-current={actual || undefined}
                  onClick={() => elegir(index)}
                  className={cn(
                    "relative flex min-h-(--control-height-sm) w-full items-center gap-2 rounded-md px-2.5 text-left text-body-sm transition-colors duration-(--motion-fast-duration)",
                    actual ? "text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                  )}
                >
                  {/* La marca de la elegida se desliza de una a otra. */}
                  {actual && (
                    <motion.span
                      layoutId="novedad-funcion-activa"
                      aria-hidden="true"
                      className="absolute inset-0 rounded-md bg-muted"
                      transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 500, damping: 38 }}
                    />
                  )}
                  <Icon className={cn("relative size-4 shrink-0", actual && "text-primary-text")} aria-hidden="true" />
                  <span className="relative min-w-0 truncate">{titulo}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </nav>

      <div className="flex flex-col gap-2.5 px-4 py-4 sm:min-h-0 sm:overflow-hidden sm:px-6">
        <div className="min-h-0 flex-1 space-y-2.5" aria-live="polite">
          <AnimatePresence mode="wait">
            <motion.div key={funcion.id} className="space-y-2.5"
              initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={reduced ? undefined : { opacity: 0 }}
              transition={{ duration: reduced ? 0 : 0.15 }}>
              {funcion.pregunta && (
                <motion.p initial={entrar} animate={{ opacity: 1, y: 0 }}
                  className="ml-auto w-fit max-w-[85%] rounded-(--radius-panel) rounded-br-(--radius-control) bg-muted px-3.5 py-2 text-body-md text-foreground">
                  {funcion.pregunta}
                </motion.p>
              )}
              {paso >= 1 && (
                <div className="flex items-start gap-2">
                  <span className="shrink-0"><FrogMascotLazy tamano="chica" state={paso < 3 ? "working" : "done"} name={NOMBRE_ASISTENTE} showTag={false} /></span>
                  <div className="min-w-0 flex-1 space-y-2">
                    {paso === 1 ? (
                      <span className="flex h-7 items-center gap-1" aria-label={`${NOMBRE_ASISTENTE} está escribiendo`}>
                        {[0, 1, 2].map(i => (
                          <motion.span key={i} className="size-1.5 rounded-full bg-muted-foreground"
                            animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }} />
                        ))}
                      </span>
                    ) : (
                      <motion.p initial={entrar} animate={{ opacity: 1, y: 0 }} className="text-body-md text-foreground">
                        {funcion.respuesta}
                      </motion.p>
                    )}
                    {paso >= 3 && funcion.entrega && (
                      <motion.div initial={reduced ? false : { opacity: 0, y: 6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 30 }}>
                        <div key={funcion.id}>{funcion.entrega}</div>
                      </motion.div>
                    )}
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {funcion.consulta && (
          <div className="flex justify-end">
            <Button type="button" size="sm" className="max-sm:w-full" onClick={() => onProbar(funcion.consulta)}>
              Probar ahora
              <ArrowUpRight aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
