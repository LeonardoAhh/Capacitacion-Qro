"use client"

import { useState } from "react"
import { RecordDialog } from "@/components/ui/record-dialog"
import { Flag } from "lucide-react"
import { RECORD_FIELDS_INLINE, RecordField } from "@/components/ui/record-field"
import { cn } from "@/lib/utils"
import { SaveStatus } from "@/components/ui/save-status"
import { useAutosave } from "@/lib/hooks/useAutosave"
import {
  etiquetaEstado, etiquetaPrioridad, etiquetaTipo, KANBAN_REPETICIONES, normalizarTarjeta, validarTarjeta,
  type DatosTarjeta, type KanbanMiembro, type KanbanTarjeta, type KanbanTipo,
} from "@/lib/kanban"
import { COLOR_PRIORIDAD, KanbanBloqueo, KanbanFechas } from "./kanban-meta"
import { KanbanContenidoFields, KanbanSeguimientoFields } from "./kanban-card-dialog"

export const formDe = (tarjeta: KanbanTarjeta): DatosTarjeta => ({
  tipo: tarjeta.tipo,
  estado: tarjeta.estado,
  prioridad: tarjeta.prioridad,
  responsable_id: tarjeta.responsable_id,
  titulo: tarjeta.titulo,
  descripcion: tarjeta.descripcion,
  fecha_inicio: tarjeta.fecha_inicio,
  fecha_limite: tarjeta.fecha_limite,
  repeticion: tarjeta.repeticion,
  colaboradores: tarjeta.colaboradores,
})

/** Vista previa de solo lectura de la tarjeta (ficha en modal o junto al tablero). */
export function KanbanFichaPreview({ tarjeta, miembrosPorId }: { tarjeta: KanbanTarjeta; miembrosPorId: Map<string, KanbanMiembro> }) {
  const nombreDe = (id: string | null) => (id && miembrosPorId.get(id)?.nombre) || null
  const colaboradores = tarjeta.colaboradores.map(nombreDe).filter(Boolean).join(", ")
  const avisos = tarjeta.estado !== "concluido" && <KanbanBloqueo tarjeta={tarjeta} />
  return (
    // La descripción es el contenido; debajo, los datos en filas compactas. Lo vacío no se muestra.
    <div className="grid gap-4">
      {avisos}
      {tarjeta.descripcion && (
        <p className="whitespace-pre-line break-words text-body-md text-foreground">{tarjeta.descripcion}</p>
      )}
      <dl className={cn(RECORD_FIELDS_INLINE, tarjeta.descripcion && "border-t border-border pt-4")}>
        <RecordField inline label="Estado">{etiquetaEstado(tarjeta.estado)}</RecordField>
        <RecordField inline label="Prioridad">
          <span className="inline-flex items-center gap-1.5">
            <Flag className={cn("size-3.5 shrink-0 fill-current", COLOR_PRIORIDAD[tarjeta.prioridad])} aria-hidden="true" />
            {etiquetaPrioridad(tarjeta.prioridad)}
          </span>
        </RecordField>
        <RecordField inline label="Responsable">{nombreDe(tarjeta.responsable_id) ?? "Sin asignar"}</RecordField>
        {colaboradores && <RecordField inline label="Colaboradores">{colaboradores}</RecordField>}
        {(tarjeta.fecha_inicio || tarjeta.fecha_limite) && (
          <RecordField inline label="Fechas"><KanbanFechas tarjeta={tarjeta} /></RecordField>
        )}
        {tarjeta.repeticion !== "ninguna" && (
          <RecordField inline label="Repetir">{KANBAN_REPETICIONES.find(item => item.repeticion === tarjeta.repeticion)?.label}</RecordField>
        )}
        <RecordField inline label="Tipo">{etiquetaTipo(tarjeta.tipo)}</RecordField>
      </dl>
    </div>
  )
}

/**
 * Ficha de la tarjeta (RecordDialog): abre en vista previa de solo lectura con todos sus datos.
 * Editar pasa a los campos (contenido y seguimiento juntos), que se guardan solos. Eliminar va a
 * la izquierda.
 */
export function KanbanCardRecord({
  tarjeta, miembros, miembrosPorId, tipos, onClose, onSave, onDelete,
}: {
  tarjeta: KanbanTarjeta | null
  miembros: KanbanMiembro[]
  /** Tipos que se pueden elegir (los del tablero). */
  tipos?: readonly KanbanTipo[]
  miembrosPorId: Map<string, KanbanMiembro>
  onClose: () => void
  /** Guarda sin aviso de éxito; devuelve false si falló (y ya avisó el error). */
  onSave: (tarjeta: KanbanTarjeta, datos: DatosTarjeta) => Promise<boolean>
  /** Elimina la tarjeta; devuelve false si falló (y ya avisó el error). */
  onDelete: (tarjeta: KanbanTarjeta) => Promise<boolean>
}) {
  const [form, setForm] = useState<DatosTarjeta | null>(() => tarjeta && formDe(tarjeta))
  const [falta, setFalta] = useState<string | null>(null)
  const autosave = useAutosave<{ tarjeta: KanbanTarjeta; datos: DatosTarjeta }>(({ tarjeta: target, datos }) => onSave(target, datos))

  // Cada apertura parte de los datos actuales de la tarjeta.
  const [openedFor, setOpenedFor] = useState<string | null>(tarjeta?.id ?? null)
  const currentKey = tarjeta?.id ?? null
  if (currentKey !== openedFor) {
    setOpenedFor(currentKey)
    if (tarjeta) {
      setForm(formDe(tarjeta))
      setFalta(null)
      autosave.reset()
    }
  }

  if (!tarjeta || !form) return null

  function update<K extends keyof DatosTarjeta>(field: K, value: DatosTarjeta[K]) {
    if (!tarjeta || !form) return
    const next = { ...form, [field]: value }
    setForm(next)
    const datos = normalizarTarjeta(next)
    const motivo = validarTarjeta(datos)
    setFalta(motivo)
    // Incompleta no se guarda: el motivo se ve en el encabezado.
    if (motivo) autosave.reset()
    else autosave.schedule({ tarjeta, datos })
  }

  const close = () => {
    // Lo pendiente se guarda al cerrar, sin esperar la pausa.
    void autosave.flush()
    onClose()
  }

  const avisos = tarjeta.estado !== "concluido" && <KanbanBloqueo tarjeta={tarjeta} />

  return (
    <RecordDialog
      open
      onClose={close}
      title={tarjeta.titulo || "Tarjeta"}
      status={<SaveStatus status={falta ? "error" : autosave.status} error={falta ?? undefined} />}
      preview={(
        <KanbanFichaPreview tarjeta={tarjeta} miembrosPorId={miembrosPorId} />
      )}
      detail={(
        <div className="grid gap-5">
          {avisos}
          <div className="grid gap-4">
            <KanbanContenidoFields form={form} update={update} invalid={Boolean(falta)} tipos={tipos} />
          </div>
          <KanbanSeguimientoFields form={form} update={update} miembros={miembros} invalid={Boolean(falta)} />
        </div>
      )}
      remove={{
        title: "¿Eliminar tarjeta?",
        description: <p>Se eliminará «{tarjeta.titulo}» para todo el equipo. No se puede deshacer.</p>,
        onConfirm: () => {
          // Lo que faltaba guardar ya no aplica: la tarjeta se va.
          autosave.reset()
          return onDelete(tarjeta)
        },
      }}
    />
  )
}
