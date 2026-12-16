"use client"

import { useEffect, type ReactNode } from "react"
import { X } from "lucide-react"
import { AnimatePresence, motion, type Transition } from "framer-motion"
import { useAppReducedMotion } from "@/components/app-transition"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { SIDE_PANEL_QUERY } from "@/components/ui/side-panel"
import { Pista } from "@/components/ui/tooltip"
import { useMediaQuery } from "@/lib/hooks/useMediaQuery"
import { useAvisarFichaAbierta } from "@/lib/ficha-abierta"
import { MOTION } from "@/lib/motion"

/** Abrir y cerrar con la misma duración y curva del panel del asistente y de la barra lateral. */
const ANCHO: Transition = { duration: MOTION.layout, ease: MOTION.easeOut }
const FUNDIDO: Transition = { duration: MOTION.fast }

/**
 * Prueba: marco de una ficha junto a su lista (Candidatos, Kanban de Reclutamiento). Desde lg es
 * una tarjeta dentro de la página, a la derecha; en tablet y celular, hoja desde abajo del alto de
 * su contenido.
 */
export function FichaLateral({ open, titulo, aside, onClose, children }: {
  open: boolean
  titulo: string
  /** Junto al título, p. ej. el estado del autoguardado. */
  aside?: ReactNode
  onClose: () => void
  children: ReactNode
}) {
  const lateral = useMediaQuery(SIDE_PANEL_QUERY)
  const reduced = useAppReducedMotion()
  // Junto al contenido la barra lateral se oculta sola para dejarle espacio.
  useAvisarFichaAbierta(open && lateral)
  // En la hoja Escape lo cierra el Dialog; junto a la tabla, aquí. Si Escape cerró un menú adentro, no.
  useEffect(() => {
    if (!open || !lateral) return
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !event.defaultPrevented) onClose() }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, lateral, onClose])

  if (lateral) {
    // El ancho crece desde 0 y la tabla se angosta a la par; por dentro el ancho es fijo, así el
    // contenido se recorta y no se reacomoda. El hueco con la tabla va adentro para animarse también.
    // Crece también si se monta ya abierta (Nueva tarjeta del Kanban).
    return (
      <AnimatePresence>
      {open && <motion.div
        initial={reduced ? { opacity: 0 } : { width: 0 }}
        animate={reduced ? { opacity: 1, transition: FUNDIDO } : { width: "auto", transition: ANCHO }}
        exit={reduced ? { opacity: 0, transition: FUNDIDO } : { width: 0, transition: ANCHO }}
        className="sticky top-0 shrink-0 overflow-clip [overflow-clip-margin:0.25rem]"
      >
      <div className="pl-4 dense:pl-3">
      <Card asChild className="flex w-xl flex-col overflow-hidden">
        <section aria-label={titulo}>
          <div className="flex min-h-(--workspace-header-height) shrink-0 items-center gap-2 border-b px-(--card-padding)">
            <h2 className="min-w-0 flex-1 truncate text-label-sm text-foreground">{titulo}</h2>
            {aside}
            <Pista texto="Cerrar"><Button type="button" variant="ghost" size="icon-sm" aria-label="Cerrar" onClick={onClose}>
              <X className="size-4" aria-hidden="true" />
            </Button></Pista>
          </div>
          {children}
        </section>
      </Card>
      </div>
      </motion.div>}
      </AnimatePresence>
    )
  }

  return (
    <ResponsiveShell open={open} onClose={onClose} placement="bottom" title={titulo}>
      <ModalHeader title={titulo} aside={aside} onClose={onClose} />
      {children}
    </ResponsiveShell>
  )
}
