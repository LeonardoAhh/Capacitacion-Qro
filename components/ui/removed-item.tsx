"use client"

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { motion } from "framer-motion"
import { Trash2 } from "lucide-react"

import { APP_TRANSITION_EASE, useAppReducedMotion } from "@/components/app-transition"
import { TableCell, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"

/** Cuánto se lee el aviso, cuánto dura la grieta, cuánto tarda en caer y en cerrarse el hueco. */
const AVISO_MS = 780
const GRIETA_MS = 180
const CAIDA_MS = 520
const CIERRE_MS = 260
/** La mitad derecha cede un poco después que la izquierda. */
const RETRASO_DERECHA_MS = 70

type Fase = "aviso" | "grieta" | "cae" | "cierra"

/**
 * Grieta irregular por el centro, en px para que se vea igual en una fila de teléfono y en una de
 * escritorio. Cada mitad usa los mismos puntos, así que juntas se leen como una sola pieza.
 */
const GRIETA = ["calc(50% + 6px) 0", "calc(50% - 5px) 28%", "calc(50% + 4px) 52%", "calc(50% - 6px) 76%", "calc(50% + 2px) 100%"]
const GRIETA_SVG_PATH = "M 16 0 L 5 28 L 14 52 L 4 76 L 12 100"
const CLIP = {
  izquierda: `polygon(0 0, ${GRIETA.join(", ")}, 0 100%)`,
  derecha: `polygon(${GRIETA.join(", ")}, 100% 100%, 100% 0)`,
}

/**
 * Registro recién borrado: el registro toma fondo sólido destructive, se dibuja una grieta
 * por el centro, sus dos mitades se separan con sombra y caen; luego el hueco se cierra y
 * `onDone` lo quita de la lista. Con movimiento reducido solo se ve el aviso.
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
  // La lista se vuelve a dibujar mientras el registro cae: los tiempos corren una vez y llaman al onDone más reciente.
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
      const fin = window.setTimeout(done, AVISO_MS)
      return () => window.clearTimeout(fin)
    }
    const pasos = [
      window.setTimeout(() => setFase("grieta"), AVISO_MS),
      window.setTimeout(() => setFase("cae"), AVISO_MS + GRIETA_MS),
      window.setTimeout(() => {
        if (boxRef.current) setCollapseFrom(boxRef.current.getBoundingClientRect().height)
        setFase("cierra")
      }, AVISO_MS + GRIETA_MS + CAIDA_MS + RETRASO_DERECHA_MS),
      window.setTimeout(done, AVISO_MS + GRIETA_MS + CAIDA_MS + RETRASO_DERECHA_MS + CIERRE_MS),
    ]
    return () => pasos.forEach((id) => window.clearTimeout(id))
  }, [reducedMotion])

  const aviso = (
    <span
      className={cn(
        "flex items-center gap-2 bg-destructive text-label-sm font-medium text-destructive-foreground",
        avisoClassName,
      )}
    >
      <Trash2 className="size-4 shrink-0" aria-hidden="true" />
      <span className="truncate">{label}</span>
    </span>
  )

  const mitad = (lado: "izquierda" | "derecha"): ReactNode => {
    const signo = lado === "izquierda" ? -1 : 1
    const giro = -signo
    const delaySec = lado === "derecha" ? RETRASO_DERECHA_MS / 1000 : 0

    const animate =
      fase === "aviso"
        ? { x: 0, y: 0, rotate: 0, scale: 1, opacity: 1 }
        : fase === "grieta"
          ? { x: signo * 5, y: 2, rotate: giro * 2.5, scale: 1, opacity: 1 }
          : { x: signo * 24, y: 96, rotate: giro * 14, scale: 0.96, opacity: 0 }

    const transition =
      fase === "aviso"
        ? { duration: 0.14, ease: "easeOut" as const }
        : fase === "grieta"
          ? { duration: GRIETA_MS / 1000, ease: "easeOut" as const }
          : {
              duration: CAIDA_MS / 1000,
              delay: delaySec,
              y: { duration: CAIDA_MS / 1000, ease: [0.5, 0, 0.9, 0.5] as const, delay: delaySec },
              opacity: { duration: CAIDA_MS / 2000, delay: CAIDA_MS / 2000 + delaySec },
            }

    return (
      <motion.span
        aria-hidden="true"
        className={cn(
          "absolute inset-0 will-change-transform",
          fase !== "aviso" && "shadow-(--floating-shadow)",
        )}
        style={{ clipPath: CLIP[lado], transformOrigin: lado === "izquierda" ? "0% 0%" : "100% 0%" }}
        initial={{ opacity: 0.85, scale: 0.99 }}
        animate={animate}
        transition={transition}
      >
        {aviso}
      </motion.span>
    )
  }

  return (
    <motion.div
      ref={boxRef}
      role="status"
      className={fase === "cierra" ? "relative overflow-hidden" : "relative z-10 overflow-x-clip"}
      initial={false}
      animate={fase === "cierra" ? { height: 0, opacity: 0 } : { height: collapseFrom ?? "auto", opacity: 1 }}
      transition={{ duration: CIERRE_MS / 1000, ease: APP_TRANSITION_EASE }}
    >
      <span className={cn("block", !reducedMotion && "invisible")}>{aviso}</span>
      {!reducedMotion && (
        <>
          {mitad("izquierda")}
          {mitad("derecha")}
          {fase === "grieta" && (
            <svg
              aria-hidden="true"
              viewBox="0 0 20 100"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-y-0 left-1/2 z-20 h-full w-5 -translate-x-1/2"
            >
              <motion.path
                d={GRIETA_SVG_PATH}
                fill="none"
                className="stroke-background"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: (GRIETA_MS * 0.7) / 1000, ease: "easeOut" }}
              />
            </svg>
          )}
        </>
      )}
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

/** Tarjeta recién borrada en un tablero (Kanban): misma superficie sólida con el aviso. */
export function RemovedCard({ label, onDone }: { label: string; onDone: () => void }) {
  return (
    <RemovedItem
      label={label}
      onDone={onDone}
      avisoClassName="rounded-xl border border-destructive p-3 shadow-(--floating-shadow)"
    />
  )
}
