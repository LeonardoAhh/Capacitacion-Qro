"use client"

import { BellRing, BriefcaseBusiness } from "lucide-react"
import { RemovedCard } from "@/components/ui/removed-item"
import { Card } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import {
  KanbanBloqueo, KanbanFechas, KanbanPersonas, KanbanPrioridadFlag, KanbanTarjetaMenu, useKanbanAcciones,
} from "@/components/content/kanban-meta"
import type { KanbanMiembro, KanbanTarjeta } from "@/lib/kanban"

interface KanbanCardProps {
  tarjeta: KanbanTarjeta
  miembros: Map<string, KanbanMiembro>
}

/** Tarjeta compacta: título (con campana si es recordatorio), bloqueo, fechas, prioridad alta y personas; la descripción está en la ficha. Arrastrable entre columnas. */
export function KanbanCard({ tarjeta, miembros }: KanbanCardProps) {
  const { ver, removingId, quitar, faltantes, bloquear } = useKanbanAcciones()
  // Vacante: lo que falta hoy en su puesto, leído de la plantilla (no se guarda en la tarjeta).
  const faltan = tarjeta.tipo === "vacante" && tarjeta.plantilla_id ? faltantes?.get(tarjeta.plantilla_id) : undefined
  const concluida = tarjeta.estado === "concluido"
  if (tarjeta.id === removingId) return <RemovedCard label="Tarjeta eliminada" onDone={() => quitar(tarjeta.id)} />

  return (
    <Card asChild interactive>
    <article
      draggable
      onDragStart={event => {
        event.dataTransfer.setData("text/plain", tarjeta.id)
        event.dataTransfer.effectAllowed = "move"
      }}
      aria-label={tarjeta.titulo}
      className="group relative grid cursor-grab gap-1 p-3 active:cursor-grabbing"
    >
      {/* El menú ⋯ flota en la esquina; el título le deja su lugar (pr-6). */}
      <KanbanTarjetaMenu tarjeta={tarjeta} className="absolute right-1.5 top-1.5" />

      {/* Casi todas son actividades: solo el recordatorio lleva marca, una campana antes del título.
          Sin menú ⋯ (Reclutamiento), las personas van en esa esquina, junto al título. */}
      <div className="flex items-start gap-2">
      <button type="button" onClick={() => ver(tarjeta)}
        className={cn(
          "line-clamp-2 min-w-0 flex-1 break-words rounded-md text-left text-label-sm",
          bloquear && "pr-6",
          concluida ? "text-muted-foreground" : "text-foreground",
        )}>
        {tarjeta.tipo === "recordatorio" && (
          <><BellRing className="mr-1.5 inline size-3.5 -translate-y-px text-muted-foreground" aria-hidden="true" /><span className="sr-only">Recordatorio: </span></>
        )}
        {tarjeta.tipo === "vacante" && (
          <><BriefcaseBusiness className="mr-1.5 inline size-3.5 -translate-y-px text-muted-foreground" aria-hidden="true" /><span className="sr-only">Vacante: </span></>
        )}
        {tarjeta.titulo}
      </button>
      {!bloquear && <KanbanPersonas tarjeta={tarjeta} miembros={miembros} />}
      </div>

      {!concluida && <KanbanBloqueo tarjeta={tarjeta} />}

      {faltan !== undefined && (
        <p className={cn("text-body-sm", faltan > 0 ? "text-warning-deep" : "text-success")}>
          {faltan > 0 ? `Faltan ${faltan} en el puesto` : "Puesto cubierto"}
        </p>
      )}

      {(bloquear || tarjeta.fecha_inicio || tarjeta.fecha_limite || tarjeta.prioridad === "alta") && (
      <div className="mt-0.5 flex min-h-6 items-center gap-2">
        <KanbanFechas tarjeta={tarjeta} />
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {/* Solo Alta se marca en el tablero: si todas llevan bandera, el rojo deja de avisar. */}
          {tarjeta.prioridad === "alta" && <KanbanPrioridadFlag prioridad={tarjeta.prioridad} />}
          {bloquear && <KanbanPersonas tarjeta={tarjeta} miembros={miembros} />}
        </div>
      </div>
      )}
    </article>
    </Card>
  )
}
