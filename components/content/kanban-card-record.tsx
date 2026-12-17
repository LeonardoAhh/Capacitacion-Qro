"use client"

import { useState } from "react"
import { RecordDialog } from "@/components/ui/record-dialog"
import { SaveStatus } from "@/components/ui/save-status"
import { useAutosave } from "@/lib/hooks/useAutosave"
import {
  normalizarTarjeta, validarTarjeta,
  type DatosTarjeta, type KanbanMiembro, type KanbanTarjeta, type KanbanTipo,
} from "@/lib/kanban"
import { KanbanBloqueo } from "./kanban-meta"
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

/**
 * Ficha de la tarjeta (RecordDialog): abre directo en sus campos (contenido y seguimiento juntos),
 * que se guardan solos. Eliminar va a la izquierda.
 */
export function KanbanCardRecord({
  tarjeta, miembros, tipos, onClose, onSave, onDelete,
}: {
  tarjeta: KanbanTarjeta | null
  miembros: KanbanMiembro[]
  /** Tipos que se pueden elegir (los del tablero). */
  tipos?: readonly KanbanTipo[]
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
      detail={(
        <div className="grid gap-6 dense:gap-4">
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
