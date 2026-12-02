"use client"

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { motion } from "framer-motion"
import { Trash2 } from "lucide-react"

import { APP_TRANSITION_EASE, useAppReducedMotion } from "@/components/app-transition"
import { TableCell, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"

/** Cuánto se lee el aviso, cuánto dura la grieta, cuánto tarda en caer y en cerrarse el hueco. */
const AVISO_MS = 900
const GRIETA_MS = 140
const CAIDA_MS = 520
const CIERRE_MS = 280
/** La mitad derecha cede un poco después que la izquierda. */
const RETRASO_DERECHA_MS = 70

type Fase = "aviso" | "grieta" | "cae" | "cierra"

/**
 * Grieta irregular por el centro, en px para que se vea igual en una fila de teléfono y en una de
 * escritorio. Cada mitad usa los mismos puntos, así que juntas se leen como una sola pieza.
 */
const GRIETA = ["calc(50% + 6px) 0", "calc(50% - 5px) 28%", "calc(50% + 4px) 52%", "calc(50% - 6px) 76%", "calc(50% + 2px) 100%"]
const CLIP = {
  izquierda: `polygon(0 0, ${GRIETA.join(", ")}, 0 100%)`,
  derecha: `polygon(${GRIETA.join(", ")}, 100% 100%, 100% 0)`,
}

/** Fondo del aviso: la superficie de la tarjeta con un tinte rojo, opaco para tapar lo que pasa debajo al caer. */
const SUPERFICIE = "linear-gradient(hsl(var(--destructive) / 0.06), hsl(var(--destructive) / 0.06)), hsl(var(--card))"

/**
 * Registro recién borrado: el registro se vuelve el aviso ("Empleado eliminado"), se agrieta por el
 * centro y sus dos mitades caen con el texto; luego el hueco se cierra y `onDone` lo quita de la lista.
 * Con movimiento reducido solo se ve el aviso. `avisoClassName` da la forma: fila de tabla o tarjeta.
 */
function RemovedItem({ label, avisoClassName, onDone }: { label: string; avisoClassName: string; onDone: () => void }) {
  const reducedMotion = useAppReducedMotion()
  const [fase, setFase] = useState<Fase>("aviso")
  // La lista se vuelve a dibujar mientras el registro cae (datos que llegan, el modal que se cierra):
  // los tiempos corren una sola vez y siempre llaman al onDone más reciente.
  const onDoneRef = useRef(onDone)
  useEffect(() => { onDoneRef.current = onDone })

  useEffect(() => {
    const done = () => onDoneRef.current()
    if (reducedMotion) {
      const fin = window.setTimeout(done, AVISO_MS)
      return () => window.clearTimeout(fin)
    }
    const pasos = [
      window.setTimeout(() => setFase("grieta"), AVISO_MS),
      window.setTimeout(() => setFase("cae"), AVISO_MS + GRIETA_MS),
      window.setTimeout(() => setFase("cierra"), AVISO_MS + GRIETA_MS + CAIDA_MS + RETRASO_DERECHA_MS),
      window.setTimeout(done, AVISO_MS + GRIETA_MS + CAIDA_MS + RETRASO_DERECHA_MS + CIERRE_MS),
    ]
    return () => pasos.forEach((id) => window.clearTimeout(id))
  }, [reducedMotion])

  const aviso = (
    <span className={cn("flex items-center gap-2 text-label-sm text-destructive", avisoClassName)}
      style={{ background: SUPERFICIE }}>
      <Trash2 className="size-4 shrink-0" aria-hidden="true" />
      {label}
    </span>
  )
  // Cada mitad cuelga de su esquina superior exterior: la grieta se abre, el borde roto baja y cae.
  const mitad = (lado: "izquierda" | "derecha"): ReactNode => {
    const signo = lado === "izquierda" ? -1 : 1
    const giro = -signo
    const animate =
      fase === "aviso" ? { x: 0, y: 0, rotate: 0, opacity: 1 }
      : fase === "grieta" ? { x: signo * 3, y: 2, rotate: giro * 2, opacity: 1 }
      : { x: signo * 14, y: 72, rotate: giro * 10, opacity: 0 }
    const transition =
      fase === "grieta" ? { duration: GRIETA_MS / 1000, ease: "easeOut" as const }
      : {
          duration: CAIDA_MS / 1000,
          delay: lado === "derecha" ? RETRASO_DERECHA_MS / 1000 : 0,
          // Acelera como algo que cae; la opacidad se va solo en el último tramo.
          y: { duration: CAIDA_MS / 1000, ease: [0.5, 0, 0.9, 0.5] as const, delay: lado === "derecha" ? RETRASO_DERECHA_MS / 1000 : 0 },
          opacity: { duration: CAIDA_MS / 2000, delay: (CAIDA_MS / 2 + (lado === "derecha" ? RETRASO_DERECHA_MS : 0)) / 1000 },
        }
    return (
      <motion.span
        aria-hidden="true"
        className="absolute inset-0 will-change-transform"
        style={{ clipPath: CLIP[lado], transformOrigin: lado === "izquierda" ? "0% 0%" : "100% 0%" }}
        initial={false}
        animate={animate}
        transition={transition}
      >
        {aviso}
      </motion.span>
    )
  }

  return (
    <motion.div
      role="status"
      // Al caer, las mitades salen por encima de lo que sigue; al cerrarse el hueco, se recorta.
      // A los lados nunca salen: si no, la tabla o la página muestran una barra de scroll mientras caen.
      className={fase === "cierra" ? "relative overflow-hidden" : "relative z-10 overflow-x-clip"}
      initial={false}
      animate={fase === "cierra" ? { height: 0 } : { height: "auto" }}
      transition={{ duration: CIERRE_MS / 1000, ease: APP_TRANSITION_EASE }}
    >
      {/* El aviso en flujo da el alto; encima van sus dos mitades, que juntas se leen completas y al
          romperse caen. Sin movimiento se muestra el aviso tal cual. */}
      <span className={cn("block", !reducedMotion && "invisible")}>{aviso}</span>
      {!reducedMotion && <>{mitad("izquierda")}{mitad("derecha")}</>}
      <span className="sr-only">{label}</span>
    </motion.div>
  )
}

/**
 * Columnas que el encabezado muestra ahora. En móvil las columnas ocultas (`hidden md:table-cell`)
 * no existen, y un colSpan mayor crea columnas fantasma que en `table-fixed` se quedan con el ancho.
 */
function visibleColumns(cell: HTMLTableCellElement): number | null {
  const head = cell.closest("table")?.tHead?.rows[0]
  if (!head) return null
  let total = 0
  for (const th of Array.from(head.cells)) {
    if (getComputedStyle(th).display !== "none") total += th.colSpan
  }
  return total || null
}

/** Fila de tabla de un registro recién borrado (Plantilla, Plan anual, DNC, exámenes, Safe Walk…). */
export function RemovedTableRow({ colSpan, label, onDone }: { colSpan: number; label: string; onDone: () => void }) {
  const cellRef = useRef<HTMLTableCellElement>(null)
  const [span, setSpan] = useState(colSpan)

  // El encabezado cambia de tamaño cuando cambian sus columnas: al girar el teléfono, al cruzar
  // un breakpoint o al abrir el panel de detalle.
  useLayoutEffect(() => {
    const cell = cellRef.current
    const head = cell?.closest("table")?.tHead
    if (!cell || !head) return
    const measure = () => setSpan(visibleColumns(cell) ?? colSpan)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(head)
    return () => observer.disconnect()
  }, [colSpan])

  return (
    <TableRow className="hover:bg-transparent">
      <TableCell ref={cellRef} colSpan={span} className="p-0">
        <RemovedItem label={label} onDone={onDone}
          avisoClassName="px-(--table-cell-padding-x) py-(--table-cell-padding-y)" />
      </TableCell>
    </TableRow>
  )
}

/** Tarjeta recién borrada en un tablero (Kanban): misma superficie que la tarjeta, con el aviso. */
export function RemovedCard({ label, onDone }: { label: string; onDone: () => void }) {
  return <RemovedItem label={label} onDone={onDone} avisoClassName="rounded-xl border border-border bg-card p-3 shadow-(--floating-shadow)" />
}
