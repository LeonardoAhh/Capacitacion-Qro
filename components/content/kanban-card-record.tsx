"use client"

import { useState } from "react"
import { CalendarClock, HandHelping } from "lucide-react"
import { RecordDialog } from "@/components/ui/record-dialog"
import { SaveStatus } from "@/components/ui/save-status"
import { useAutosave } from "@/lib/hooks/useAutosave"
import {
  normalizarTarjeta, validarTarjeta,
  type DatosTarjeta, type KanbanComentario, type KanbanMiembro, type KanbanPaso, type KanbanTarjeta,
} from "@/lib/kanban"
import { KanbanBloqueo } from "./kanban-meta"
import { KanbanAutoria, KanbanContenidoFields, KanbanSeguimientoFields } from "./kanban-card-dialog"
import { KanbanChecklist, KanbanComentarios } from "./kanban-detail-dialog"

const formDe = (tarjeta: KanbanTarjeta): DatosTarjeta => ({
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
 * Ficha de la tarjeta (RecordDialog, como la del empleado): el contenido se edita en el detalle y
 * se guarda solo, junto a sus pasos y comentarios; Seguimiento (estado, personas, fechas) es un
 * apartado en el pie y Eliminar va a la izquierda.
 */
export function KanbanCardRecord({
  tarjeta, miembros, miembrosPorId, pasos, comentarios, userId, onClose, onSave, onDelete,
  onAgregarPaso, onMarcarPaso, onEliminarPaso, onComentar, onEliminarComentario,
}: {
  tarjeta: KanbanTarjeta | null
  miembros: KanbanMiembro[]
  miembrosPorId: Map<string, KanbanMiembro>
  pasos: KanbanPaso[]
  comentarios: KanbanComentario[]
  userId: string | null
  onClose: () => void
  /** Guarda sin aviso de éxito; devuelve false si falló (y ya avisó el error). */
  onSave: (tarjeta: KanbanTarjeta, datos: DatosTarjeta) => Promise<boolean>
  /** Elimina la tarjeta; devuelve false si falló (y ya avisó el error). */
  onDelete: (tarjeta: KanbanTarjeta) => Promise<boolean>
  onAgregarPaso: (texto: string) => Promise<void>
  onMarcarPaso: (paso: KanbanPaso, hecho: boolean) => void
  onEliminarPaso: (paso: KanbanPaso) => void
  onComentar: (texto: string) => Promise<void>
  onEliminarComentario: (comentario: KanbanComentario) => void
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

  const concluida = tarjeta.estado === "concluido"

  return (
    <RecordDialog
      open
      onClose={close}
      title={tarjeta.titulo || "Tarjeta"}
      status={<SaveStatus status={falta ? "error" : autosave.status} error={falta ?? undefined} />}
      detail={(
        <div className="grid gap-5">
          {(!concluida && tarjeta.bloqueo_motivo) || (tarjeta.necesita_apoyo && tarjeta.apoyo_nota) ? (
            <div className="grid gap-2">
              {!concluida && <KanbanBloqueo tarjeta={tarjeta} />}
              {tarjeta.necesita_apoyo && tarjeta.apoyo_nota && (
                <p className="flex items-start gap-1.5 text-body-sm text-foreground">
                  <HandHelping className="mt-0.5 size-4 shrink-0 text-info" aria-hidden="true" />
                  <span>Pide apoyo: {tarjeta.apoyo_nota}</span>
                </p>
              )}
            </div>
          ) : null}
          <div className="grid gap-4">
            <KanbanContenidoFields form={form} update={update} invalid={Boolean(falta)} />
          </div>
          <KanbanChecklist tarjeta={tarjeta} pasos={pasos} onAgregar={onAgregarPaso} onMarcar={onMarcarPaso} onEliminar={onEliminarPaso} />
          <div className="border-t border-border" aria-hidden="true" />
          <KanbanComentarios tarjeta={tarjeta} comentarios={comentarios} miembros={miembrosPorId} userId={userId}
            onComentar={onComentar} onEliminar={onEliminarComentario} />
          <KanbanAutoria tarjeta={tarjeta} miembros={miembros} />
        </div>
      )}
      sections={[{
        id: "seguimiento",
        title: "Seguimiento",
        icon: <CalendarClock aria-hidden="true" />,
        content: <KanbanSeguimientoFields form={form} update={update} miembros={miembros} invalid={Boolean(falta)} />,
      }]}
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
