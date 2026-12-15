"use client"

import { useEffect, useState } from "react"
import { Check, Pencil, Trash2 } from "lucide-react"
import { ModalBody, ModalFooter } from "@/components/ui/responsive-shell"
import { SaveStatus } from "@/components/ui/save-status"
import { useAutosave } from "@/lib/hooks/useAutosave"
import {
  normalizarTarjeta, validarTarjeta,
  type DatosTarjeta, type KanbanMiembro, type KanbanTarjeta, type KanbanTipo,
} from "@/lib/kanban"
import { FichaLateral } from "./ficha-lateral"
import { KanbanContenidoFields, KanbanSeguimientoFields } from "./kanban-card-dialog"
import { formDe, KanbanFichaPreview } from "./kanban-card-record"
import { KanbanBloqueo } from "./kanban-meta"

/**
 * Prueba (Kanban de Reclutamiento): la ficha de la tarjeta en FichaLateral en lugar de RecordDialog,
 * como en Candidatos. Otra tarjeta la cambia sin cerrarla; lo pendiente de la anterior se guarda antes.
 */
export function KanbanCardPanel({ tarjeta, open, miembros, miembrosPorId, tipos, onClose, onSave, onDelete }: {
  tarjeta: KanbanTarjeta | null
  open: boolean
  miembros: KanbanMiembro[]
  miembrosPorId: Map<string, KanbanMiembro>
  tipos?: readonly KanbanTipo[]
  onClose: () => void
  /** Guarda sin aviso de éxito; devuelve false si falló (y ya avisó el error). */
  onSave: (tarjeta: KanbanTarjeta, datos: DatosTarjeta) => Promise<boolean>
  onDelete: (tarjeta: KanbanTarjeta) => Promise<boolean>
}) {
  // Mientras la ficha se cierra sigue mostrando la última tarjeta.
  const [mostrada, setMostrada] = useState(tarjeta)
  if (tarjeta && tarjeta !== mostrada) setMostrada(tarjeta)
  const [form, setForm] = useState<DatosTarjeta | null>(null)
  const [falta, setFalta] = useState<string | null>(null)
  const [eliminando, setEliminando] = useState(false)
  const [editando, setEditando] = useState(false)
  const [borrando, setBorrando] = useState(false)
  const autosave = useAutosave<{ tarjeta: KanbanTarjeta; datos: DatosTarjeta }>(({ tarjeta: t, datos }) => onSave(t, datos))
  const { flush } = autosave

  // Cada tarjeta que se abre parte de sus datos actuales, en su vista previa.
  const actual = open ? tarjeta?.id ?? null : null
  const [abiertaPara, setAbiertaPara] = useState<string | null>(null)
  if (actual !== abiertaPara) {
    setAbiertaPara(actual)
    if (actual && tarjeta) {
      setForm(formDe(tarjeta))
      setFalta(null)
      setEliminando(false)
      setEditando(false)
    }
  }
  // Al cambiar de tarjeta o cerrar, lo pendiente de la anterior se guarda ya.
  useEffect(() => { void flush() }, [actual, flush])
  useEffect(() => () => { void flush() }, [flush])

  const t = mostrada
  function update<K extends keyof DatosTarjeta>(field: K, value: DatosTarjeta[K]) {
    if (!t || !form) return
    const next = { ...form, [field]: value }
    setForm(next)
    const datos = normalizarTarjeta(next)
    const motivo = validarTarjeta(datos)
    setFalta(motivo)
    // Incompleta no se guarda: el motivo se ve en el encabezado.
    if (motivo) autosave.reset()
    else autosave.schedule({ tarjeta: t, datos })
  }

  const titulo = eliminando ? "¿Eliminar tarjeta?" : t?.titulo || "Tarjeta"
  const estado = !eliminando && editando && <SaveStatus status={falta ? "error" : autosave.status} error={falta ?? undefined} />

  return (
    <FichaLateral open={open && Boolean(t && form)} titulo={titulo} aside={estado} onClose={onClose}>
      {t && form && <>
        <ModalBody>
          {eliminando ? (
            <p className="text-body-md text-muted-foreground">Se eliminará «{t.titulo}» para todo el equipo. No se puede deshacer.</p>
          ) : editando ? (
            <div className="grid gap-5">
              {t.estado !== "concluido" && <KanbanBloqueo tarjeta={t} />}
              <div className="grid gap-4">
                <KanbanContenidoFields form={form} update={update} invalid={Boolean(falta)} tipos={tipos} />
              </div>
              <KanbanSeguimientoFields form={form} update={update} miembros={miembros} invalid={Boolean(falta)} />
            </div>
          ) : (
            <KanbanFichaPreview tarjeta={t} miembrosPorId={miembrosPorId} />
          )}
        </ModalBody>
        {eliminando ? (
          <ModalFooter onCancel={() => setEliminando(false)} cancelLabel="Atrás" confirmLabel="Eliminar" confirmVariant="destructive" saving={borrando}
            onConfirm={async () => {
              // Lo que faltaba guardar ya no aplica: la tarjeta se va.
              autosave.reset()
              setBorrando(true)
              const borrada = await onDelete(t)
              setBorrando(false)
              if (borrada) onClose()
            }} />
        ) : (
          <ModalFooter
            secondaryAction={editando ? undefined : { label: "Eliminar", icon: <Trash2 aria-hidden="true" />, onClick: () => setEliminando(true), variant: "ghost", destructive: true }}
            onConfirm={() => setEditando(!editando)}
            confirmLabel={editando ? "Listo" : "Editar"}
            confirmIcon={editando ? <Check aria-hidden="true" /> : <Pencil aria-hidden="true" />}
          />
        )}
      </>}
    </FichaLateral>
  )
}
