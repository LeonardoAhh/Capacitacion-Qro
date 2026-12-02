"use client"

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { motion } from "framer-motion"
import { Trash2 } from "lucide-react"

import { APP_TRANSITION_EASE, useAppReducedMotion } from "@/components/app-transition"
import { TableCell, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"

/** Cuánto se lee el aviso antes de romperse, cuánto tarda en caer y en cerrarse el hueco. */
const AVISO_MS = 900
const CAIDA_MS = 450
const CIERRE_MS = 280

type Fase = "aviso" | "cae" | "cierra"

/**
 * Registro recién borrado: muestra el aviso ("Empleado eliminado") en su lugar, se parte en dos
 * mitades que caen y el hueco se cierra; al terminar llama a `onDone` para quitarlo de la lista.
 * Con movimiento reducido solo se ve el aviso. `aviso` da la forma: fila de tabla o tarjeta.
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
    const cae = window.setTimeout(() => setFase("cae"), AVISO_MS)
    const cierra = window.setTimeout(() => setFase("cierra"), AVISO_MS + CAIDA_MS)
    const fin = window.setTimeout(done, AVISO_MS + CAIDA_MS + CIERRE_MS)
    return () => { window.clearTimeout(cae); window.clearTimeout(cierra); window.clearTimeout(fin) }
  }, [reducedMotion])

  const aviso = (
    <span className={cn("flex items-center gap-2 text-label-sm text-destructive", avisoClassName)}>
      <Trash2 className="size-4 shrink-0" aria-hidden="true" />
      {label}
    </span>
  )
  const caida = { duration: CAIDA_MS / 1000, ease: [0.55, 0, 1, 0.45] as const }
  // Cada mitad cae girando hacia su lado: el registro "se rompe" por la mitad.
  const mitad = (lado: "izquierda" | "derecha"): ReactNode => (
    <motion.span
      aria-hidden="true"
      className="absolute inset-0"
      style={{ clipPath: lado === "izquierda" ? "inset(0 50% 0 0)" : "inset(0 0 0 50%)", transformOrigin: lado === "izquierda" ? "25% 50%" : "75% 50%" }}
      initial={false}
      animate={fase === "aviso" ? { y: 0, rotate: 0, opacity: 1 } : { y: 32, rotate: lado === "izquierda" ? -6 : 6, opacity: 0 }}
      transition={caida}
    >
      {aviso}
    </motion.span>
  )

  return (
    <motion.div
      role="status"
      // Al caer, las mitades salen por encima de lo que sigue; al cerrarse el hueco, se recorta.
      className={fase === "cierra" ? "relative overflow-hidden" : "relative z-10"}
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
  return <RemovedItem label={label} onDone={onDone} avisoClassName="rounded-md border border-border bg-card p-3" />
}
