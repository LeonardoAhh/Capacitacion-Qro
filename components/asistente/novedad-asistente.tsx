"use client"

import { useEffect, useRef, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { ArrowUpRight, ChartColumn, ClipboardPen, FileSpreadsheet, MessageCircleQuestion, ShieldAlert, UserRoundSearch } from "lucide-react"
import type { LucideIcon } from "lucide-react"
import { useAppReducedMotion } from "@/components/app-transition"
import type { FrogMascotState } from "@/components/ui/ai-agent-mascot"
import { FrogMascotLazy } from "@/components/ui/ai-agent-mascot-lazy"
import { Button } from "@/components/ui/button"
import { useMediaQuery } from "@/lib/hooks/useMediaQuery"
import { MOTION, SPRINGS } from "@/lib/motion"
import { cn } from "@/lib/utils"
import { KICKER } from "@/components/ui/section-title"

const NOMBRE_ASISTENTE = "Darío"

/**
 * Ejemplos de lo que se le puede pedir. La respuesta describe lo que hace (no inventa datos):
 * los datos reales salen al preguntarle de verdad con "Probar ahora".
 */
const EJEMPLOS: readonly { icon: LucideIcon; pregunta: string; respuesta: string }[] = [
  {
    icon: UserRoundSearch,
    pregunta: "¿A quién se le vence el contrato?",
    respuesta: "Reviso los contratos a prueba y te muestro quién vence en los próximos días, con su fecha y departamento.",
  },
  {
    icon: ClipboardPen,
    pregunta: "¿Cómo registro una incidencia?",
    respuesta: "Te explico paso a paso: botón + del encabezado, Incidencias, escribes el número de la persona, eliges qué pasó y guardas.",
  },
  {
    icon: FileSpreadsheet,
    pregunta: "Descárgame los cursos en Excel",
    respuesta: "Preparo el archivo con los datos que pidas y te dejo el botón para descargarlo en Excel o PDF.",
  },
  {
    icon: ChartColumn,
    pregunta: "¿Cómo va el cumplimiento?",
    respuesta: "Consulto el cumplimiento de capacitación y te lo muestro en una gráfica, por departamento si lo necesitas.",
  },
  {
    icon: ShieldAlert,
    pregunta: "¿Qué hallazgos están vencidos?",
    respuesta: "Busco los hallazgos de Safe Walk con plazo vencido y te llevo directo a ellos.",
  },
]

/** Cuánto "piensa" la rana antes de responder y la velocidad de escritura. */
const PIENSA_MS = 700
const LETRA_MS = 14

/**
 * Novedad del asistente: la rana a un lado y, al otro, preguntas de ejemplo. Al elegir una, la rana
 * piensa, escribe lo que haría y celebra; "Probar ahora" abre el asistente real con esa pregunta.
 */
export function NovedadAsistente({ onProbar }: { onProbar: (consulta?: string) => void }) {
  const reduced = useAppReducedMotion()
  // En el teléfono la rana va pequeña junto al texto para dejar lugar a las preguntas.
  const amplio = useMediaQuery("(min-width: 40rem)")
  const [elegido, setElegido] = useState<number | null>(null)
  const [estado, setEstado] = useState<FrogMascotState>("idle")
  const [letras, setLetras] = useState(0)
  const timers = useRef<number[]>([])

  const limpiar = () => {
    timers.current.forEach(id => window.clearTimeout(id))
    timers.current = []
  }
  useEffect(() => limpiar, [])

  const elegir = (index: number) => {
    limpiar()
    setElegido(index)
    const total = EJEMPLOS[index].respuesta.length
    if (reduced) {
      setLetras(total)
      setEstado("done")
      return
    }
    setLetras(0)
    setEstado("thinking")
    timers.current.push(window.setTimeout(() => {
      setEstado("working")
      // Escribe la respuesta de a poco, como en el chat.
      const escribir = (n: number) => {
        setLetras(n)
        if (n < total) {
          timers.current.push(window.setTimeout(() => escribir(n + 2), LETRA_MS))
        } else {
          setEstado("done")
          timers.current.push(window.setTimeout(() => setEstado(actual => (actual === "done" ? "idle" : actual)), 2400))
        }
      }
      escribir(2)
    }, PIENSA_MS))
  }

  const ejemplo = elegido === null ? null : EJEMPLOS[elegido]
  const escribiendo = ejemplo !== null && letras < ejemplo.respuesta.length

  return (
    <div className="grid grid-cols-1 sm:h-full sm:min-h-0 sm:grid-cols-[12.5rem_minmax(0,1fr)]">
      {/* La rana sigue el cursor y cambia de cara según lo que hace. */}
      <div className="flex items-center gap-3 border-b border-border px-4 py-3 text-left sm:flex-col sm:justify-center sm:gap-2 sm:py-4 sm:text-center sm:border-b-0 sm:border-r">
        <motion.div
          className="shrink-0"
          initial={reduced ? false : { opacity: 0, y: 16, scale: 0.85 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={reduced ? { duration: 0 } : { ...SPRINGS.sheet, delay: 0.1 }}
        >
          <FrogMascotLazy state={estado} tamano={amplio ? "grande" : "mediana"} name={NOMBRE_ASISTENTE} showTag={false} followPointer />
        </motion.div>
        <div className="min-w-0 space-y-0.5 sm:space-y-2">
        <p className="text-label-sm text-foreground">Pregúntale lo que sea del sistema</p>
        <p className="text-body-sm text-muted-foreground">
          Cómo hacer algo, qué está pendiente o dónde encontrarlo.
        </p>
        </div>
      </div>

      <div className="flex flex-col gap-3 px-4 py-4 sm:min-h-0 sm:overflow-y-auto sm:px-6">
        <p className="text-body-sm text-muted-foreground">Toca una pregunta para ver qué haría {NOMBRE_ASISTENTE}:</p>
        <ul className="flex flex-wrap gap-2" aria-label="Preguntas de ejemplo">
          {EJEMPLOS.map(({ icon: Icon, pregunta }, index) => (
            <li key={pregunta}>
              <motion.button
                type="button"
                aria-pressed={elegido === index}
                onClick={() => elegir(index)}
                initial={reduced ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={reduced ? { duration: 0 } : { delay: 0.15 + index * 0.05, duration: MOTION.base, ease: MOTION.easeOut }}
                className={cn(
                  "flex min-h-(--control-height-sm) items-center gap-1.5 rounded-md border px-2.5 text-body-sm transition-colors duration-(--motion-fast-duration)",
                  elegido === index
                    ? "border-primary bg-primary-container text-primary-text"
                    : "border-border bg-card text-muted-foreground hover:border-foreground/20 hover:text-foreground",
                )}
              >
                <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                {pregunta}
              </motion.button>
            </li>
          ))}
        </ul>

        {/* Respuesta de ejemplo: describe lo que hace; los datos reales salen al probarlo. */}
        {/* Toma el alto que sobra: con más o menos filas de preguntas, el modal no hace scroll. */}
        <div className="min-h-16 flex-1 rounded-md bg-muted p-3" aria-live="polite">
          <AnimatePresence mode="wait">
            {ejemplo ? (
              <motion.div
                key={elegido}
                initial={reduced ? false : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduced ? undefined : { opacity: 0 }}
                transition={{ duration: reduced ? 0 : 0.15 }}
                className="space-y-1"
              >
                <p className={KICKER}>{NOMBRE_ASISTENTE}</p>
                {estado === "thinking" && letras === 0 ? (
                  <p className="text-body-sm text-muted-foreground">Pensando…</p>
                ) : (
                  <p className="text-body-md text-foreground">
                    {ejemplo.respuesta.slice(0, letras)}
                    {escribiendo && <span className="ml-0.5 inline-block h-3.5 w-1.5 animate-pulse rounded-sm bg-foreground/60 align-middle" aria-hidden="true" />}
                  </p>
                )}
              </motion.div>
            ) : (
              <motion.p key="vacio" className="flex items-center gap-2 text-body-sm text-muted-foreground">
                <MessageCircleQuestion className="size-4 shrink-0" aria-hidden="true" />
                Aquí verás su respuesta.
              </motion.p>
            )}
          </AnimatePresence>
        </div>

        <div className="flex justify-end [&>button]:max-sm:w-full">
          <Button type="button" size="sm" onClick={() => onProbar(ejemplo?.pregunta)}>
            {ejemplo ? "Preguntarle de verdad" : "Probar ahora"}
            <ArrowUpRight aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  )
}
