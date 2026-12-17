"use client"

import { MOTION } from "@/lib/motion"
import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { motion } from "framer-motion"
import { Trash2 } from "lucide-react"

import { useAppReducedMotion } from "@/components/app-transition"
import { TableCell, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"

/** Cuánto se lee el aviso antes de recogerse (no es animación: es tiempo de lectura). */
const AVISO_MS = 450

type Fase = "aviso" | "recoge" | "cierra"

/** Recorte con margen negativo para no cortar la sombra; "recogido" deja solo el borde izquierdo. */
const EXTENDIDO = "inset(-1.5rem -1.5rem -1.5rem -1.5rem)"
const RECOGIDO = "inset(-1.5rem 100% -1.5rem -1.5rem)"

/**
 * Registro recién borrado, con la extrusión de Planta al revés: muestra el aviso en tono
 * destructivo, se recoge con un barrido de derecha a izquierda (como material que regresa a la
 * boquilla) y el hueco se cierra; `onDone` lo quita de la lista. Con movimiento reducido solo se
 * ve el aviso. Tiempos de lib/motion.ts.
 */
function RemovedItem({
  label,
  avisoClassName,
  onDone,
  onPhaseChange,
}: {
  label: string
  avisoClassName: string
  onDone: () => void
  onPhaseChange?: (fase: Fase) => void
}) {
  const reducedMotion = useAppReducedMotion()
  const [fase, setFase] = useState<Fase>("aviso")
  const boxRef = useRef<HTMLDivElement>(null)
  const [collapseFrom, setCollapseFrom] = useState<number | null>(null)
  // La lista se vuelve a dibujar mientras el registro se recoge: los tiempos corren una vez y llaman al onDone más reciente.
  const onDoneRef = useRef(onDone)
  const onPhaseRef = useRef(onPhaseChange)
  useEffect(() => {
    onDoneRef.current = onDone
    onPhaseRef.current = onPhaseChange
  })

  useEffect(() => {
    onPhaseRef.current?.(fase)
  }, [fase])

  useEffect(() => {
    const done = () => onDoneRef.current()
    if (reducedMotion) {
      const fin = window.setTimeout(done, AVISO_MS * 2)
      return () => window.clearTimeout(fin)
    }
    const recogido = AVISO_MS + MOTION.layout * 1000
    const pasos = [
      window.setTimeout(() => setFase("recoge"), AVISO_MS),
      window.setTimeout(() => {
        if (boxRef.current) setCollapseFrom(boxRef.current.getBoundingClientRect().height)
        setFase("cierra")
      }, recogido),
      window.setTimeout(done, recogido + MOTION.base * 1000),
    ]
    return () => pasos.forEach((id) => window.clearTimeout(id))
  }, [reducedMotion])

  return (
    <motion.div
      ref={boxRef}
      role="status"
      // Solo al cerrar recorta: antes la sombra de la tarjeta debe verse completa.
      className={fase === "cierra" ? "relative overflow-hidden" : "relative"}
      initial={false}
      animate={fase === "cierra" ? { height: 0 } : { height: collapseFrom ?? "auto" }}
      transition={{ duration: MOTION.base, ease: MOTION.easeOut }}
    >
      <motion.span
        className={cn("flex items-center gap-2 bg-(--card-surface) text-label-sm text-destructive", avisoClassName)}
        initial={false}
        animate={fase === "aviso" ? { clipPath: EXTENDIDO, opacity: 1 } : { clipPath: RECOGIDO, opacity: 0.4 }}
        transition={{ duration: MOTION.layout, ease: MOTION.easeIn }}
      >
        <Trash2 className="size-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </motion.span>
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
  const [closing, setClosing] = useState(false)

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
    <TableRow className={cn("hover:bg-transparent", closing && "border-b-0")}>
      <TableCell ref={cellRef} colSpan={span} style={{ padding: 0 }}>
        <RemovedItem
          label={label}
          onDone={onDone}
          onPhaseChange={fase => setClosing(fase === "cierra")}
          avisoClassName="px-(--table-cell-padding-x) py-(--table-cell-padding-y)"
        />
      </TableCell>
    </TableRow>
  )
}

/** Tarjeta recién borrada en un tablero (Kanban): la misma superficie de tarjeta con el aviso. */
export function RemovedCard({ label, onDone }: { label: string; onDone: () => void }) {
  return (
    <RemovedItem
      label={label}
      onDone={onDone}
      avisoClassName="rounded-xl border border-destructive p-3 shadow-(--floating-shadow)"
    />
  )
}
