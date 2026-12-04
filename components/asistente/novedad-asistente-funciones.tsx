"use client"

import { useEffect, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import {
  ArrowUpRight, BadgeCheck, CalendarClock, ClipboardPen, Download, FileText, ListChecks, MessagesSquare, SquarePen,
  type LucideIcon,
} from "lucide-react"
import { useAppReducedMotion } from "@/components/app-transition"
import { FrogMascotLazy } from "@/components/ui/ai-agent-mascot-lazy"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const NOMBRE_ASISTENTE = "다리오"

type Muestra = "descarga" | "incidencia" | "recordatorio" | "conversaciones" | "pendientes"

/**
 * Lo nuevo que ya hace el asistente. Cada función se ve como una conversación de muestra (datos de
 * ejemplo, nada se guarda): la pregunta, la respuesta y lo que entrega.
 */
const FUNCIONES: readonly {
  id: Muestra
  icon: LucideIcon
  titulo: string
  pregunta: string | null
  respuesta: string
  consulta: string
}[] = [
  {
    id: "descarga",
    icon: FileText,
    titulo: "Reportes oficiales",
    pregunta: "Dame el reporte de Safe Walk de esta semana",
    respuesta: "Listo: es el mismo PDF de Reports, con fotos. También Accidentes, Auditoría, Formato IT, Reporte general y Categorías.",
    consulta: "Dame el reporte de Safe Walk de esta semana",
  },
  {
    id: "incidencia",
    icon: ClipboardPen,
    titulo: "Registrar incidencias",
    pregunta: "Registra un retardo de 15 min al empleado 1234",
    respuesta: "Revisa la tarjeta y confirma. También omisiones e incumplimientos.",
    consulta: "¿Cómo registro un retardo contigo?",
  },
  {
    id: "recordatorio",
    icon: CalendarClock,
    titulo: "Recordatorios",
    pregunta: "Recuérdame el viernes revisar las evaluaciones",
    respuesta: "Revisa la tarjeta y confirma: queda en tu Kanban. También para otra persona del equipo.",
    consulta: "¿Cómo creo un recordatorio contigo?",
  },
  {
    id: "pendientes",
    icon: ListChecks,
    titulo: "Pendientes de hoy",
    pregunta: null,
    respuesta: "Al abrirme ves lo que vence hoy; toca uno y te doy el detalle.",
    consulta: "¿Qué tengo pendiente hoy?",
  },
  {
    id: "conversaciones",
    icon: MessagesSquare,
    titulo: "Varias conversaciones",
    pregunta: null,
    respuesta: "\"Nueva consulta\" ya no borra la anterior: vuelve a cualquiera desde Conversaciones.",
    consulta: "¿Cómo veo mis conversaciones anteriores?",
  },
]

/** Cuándo aparece cada parte de la muestra (ms). */
const TIEMPOS = { escribiendo: 450, respuesta: 1200, entrega: 1700 } as const

function Entrega({ tipo }: { tipo: Muestra }) {
  const [confirmado, setConfirmado] = useState(false)

  if (tipo === "descarga") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border bg-card px-2.5 py-1 text-body-sm font-medium text-foreground">
        <Download className="size-3.5 text-primary-text" aria-hidden="true" />Descargar PDF · Safe Walk · Semana 49
      </span>
    )
  }
  if (tipo === "incidencia" || tipo === "recordatorio") {
    const Icono = tipo === "incidencia" ? ClipboardPen : CalendarClock
    return (
      <div className="rounded-md border bg-card p-2.5">
        <div className="flex items-start gap-2">
          <Icono className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-label-sm text-foreground">{tipo === "incidencia" ? "Registrar retardo" : "Crear recordatorio"}</p>
            <p className="text-body-sm text-muted-foreground">
              {tipo === "incidencia" ? "Empleado 1234 · hoy · 1 retardo (15 min)" : "Revisar las evaluaciones · vence el viernes"}
            </p>
          </div>
        </div>
        <div className="mt-2 flex justify-end">
          {confirmado ? (
            <span className="flex items-center gap-1.5 text-body-sm text-muted-foreground">
              <BadgeCheck className="size-4 text-success" aria-hidden="true" />Guardado
            </span>
          ) : (
            <Button type="button" size="sm" onClick={() => setConfirmado(true)}>Confirmar</Button>
          )}
        </div>
      </div>
    )
  }
  if (tipo === "pendientes") {
    return (
      <ul className="divide-y overflow-hidden rounded-md border bg-card text-body-sm">
        {[["2", "contratos a prueba por vencer"], ["3", "evaluaciones de nuevo ingreso vencidas"]].map(([n, texto]) => (
          <li key={texto} className="flex items-center gap-3 px-3 py-1.5">
            <span className="min-w-6 text-center text-label-sm tabular-nums text-destructive">{n}</span>
            <span className="min-w-0 flex-1 text-foreground">{texto}</span>
            <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          </li>
        ))}
      </ul>
    )
  }
  return (
    <ul className="divide-y overflow-hidden rounded-md border bg-card text-body-sm">
      {["¿Qué departamento tiene más pendientes?", "Contratos por vencer en Producción"].map((titulo, i) => (
        <li key={titulo} className={cn("flex items-center gap-2 px-3 py-1.5", i === 0 && "bg-muted/60")}>
          <MessagesSquare className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-foreground">{titulo}</span>
        </li>
      ))}
      <li className="flex items-center gap-2 px-3 py-1.5 text-muted-foreground">
        <SquarePen className="size-3.5 shrink-0" aria-hidden="true" />Nueva consulta
      </li>
    </ul>
  )
}

/**
 * Segunda novedad del asistente: a la izquierda las funciones nuevas; a la derecha, la elegida se
 * reproduce como una conversación corta. "Probar ahora" abre el asistente real con una pregunta.
 */
export function NovedadAsistenteFunciones({ onProbar }: { onProbar: (consulta?: string) => void }) {
  const reduced = useAppReducedMotion()
  const [elegida, setElegida] = useState(0)
  // Paso de la muestra: 0 pregunta, 1 escribiendo, 2 respuesta, 3 entrega.
  const [paso, setPaso] = useState(reduced ? 3 : 0)
  const funcion = FUNCIONES[elegida]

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
      <nav aria-label="Funciones nuevas" className="border-b border-border px-3 py-3 sm:border-b-0 sm:border-r sm:py-4">
        <ul className="flex flex-wrap gap-1.5 sm:flex-col sm:gap-0.5">
          {FUNCIONES.map(({ id, icon: Icon, titulo }, index) => {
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
                  className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-muted px-3.5 py-2 text-body-md text-foreground">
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
                    {paso >= 3 && (
                      <motion.div initial={reduced ? false : { opacity: 0, y: 6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 30 }}>
                        <Entrega key={funcion.id} tipo={funcion.id} />
                      </motion.div>
                    )}
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="flex justify-end">
          <Button type="button" size="sm" className="max-sm:w-full" onClick={() => onProbar(funcion.consulta)}>
            Probar ahora
            <ArrowUpRight aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  )
}
