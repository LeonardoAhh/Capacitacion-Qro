"use client"

import { BarChart3, CalendarClock, EllipsisVertical, FileText, Pencil } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { KanbanCrearDesdeItem } from "@/components/content/kanban-crear-desde"
import { rangoDelMes, type TarjetaDesde } from "@/lib/kanban"
import { MESES, nombreCursoPlan, type CursoPlan } from "@/lib/plan-anual"

interface PlanAnualActionsMenuProps {
  curso: CursoPlan
  onOpen: (curso: CursoPlan) => void
  onMetrics: (curso: CursoPlan) => void
  /** Ficha del curso: editar y eliminar en un solo modal (solo lectura para quien consulta). */
  onView: (curso: CursoPlan) => void
  /** Quien edita lee "Editar"; quien consulta, "Ver detalles". */
  canEdit: boolean
}

/** Tarjeta para preparar el curso: vence al final de su mes o en la fecha reprogramada. */
function tarjetaDelCurso(curso: CursoPlan): TarjetaDesde {
  const rango = rangoDelMes(curso.anio, curso.mes)
  return {
    titulo: nombreCursoPlan(curso),
    descripcion: [
      `Plan anual · ${MESES[curso.mes - 1]} ${curso.anio}`,
      `Área que solicita: ${curso.area_solicitante}`,
      `Aplica para: ${curso.aplica_para}`,
    ].join("\n"),
    fecha_inicio: rango.fecha_inicio,
    fecha_limite: curso.reprogramado && curso.fecha_reprogramada ? curso.fecha_reprogramada : rango.fecha_limite,
  }
}

export function PlanAnualActionsMenu({ curso, onOpen, onMetrics, onView, canEdit }: PlanAnualActionsMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label={`Acciones para ${nombreCursoPlan(curso)}`}>
          <EllipsisVertical aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => onOpen(curso)}>
          <CalendarClock aria-hidden="true" />Seguimiento
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onMetrics(curso)}>
          <BarChart3 aria-hidden="true" />Métricas
        </DropdownMenuItem>
        <KanbanCrearDesdeItem datos={tarjetaDelCurso(curso)} />
        <DropdownMenuItem onSelect={() => onView(curso)}>
          {canEdit ? <><Pencil aria-hidden="true" />Editar</> : <><FileText aria-hidden="true" />Ver detalles</>}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
