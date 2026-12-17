"use client"

import { useEffect, useState } from "react"
import { Trash2 } from "lucide-react"
import { ModalBody, ModalFooter } from "@/components/ui/responsive-shell"
import { SaveStatus } from "@/components/ui/save-status"
import { useAutosave } from "@/lib/hooks/useAutosave"
import { useContextoAsistente } from "@/lib/asistente/contexto-pantalla"
import {
  normalizarTarjeta, validarTarjeta,
  type DatosTarjeta, type KanbanMiembro, type KanbanTarjeta, type KanbanTipo,
} from "@/lib/kanban"
import { FichaLateral } from "./ficha-lateral"
import { KanbanContenidoFields, KanbanSeguimientoFields } from "./kanban-card-dialog"
import { KanbanBloqueo } from "./kanban-meta"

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
 * Ficha lateral de tarjeta (FichaLateral): abre directo en sus campos (contenido y seguimiento
 * juntos) con autoguardado. Cambiar a otra tarjeta guarda lo pendiente de la anterior sin cerrar.
 */
export function KanbanCardPanel({ tarjeta, open, miembros, tipos, onClose, onSave, onDelete }: {
  tarjeta: KanbanTarjeta | null
  open: boolean
  miembros: KanbanMiembro[]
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
  const [borrando, setBorrando] = useState(false)
  const autosave = useAutosave<{ tarjeta: KanbanTarjeta; datos: DatosTarjeta }>(({ tarjeta: t, datos }) => onSave(t, datos))
  const { flush } = autosave

  // Cada tarjeta que se abre parte de sus datos actuales, directo en sus campos.
  const actual = open ? tarjeta?.id ?? null : null
  const [abiertaPara, setAbiertaPara] = useState<string | null>(null)
  if (actual !== abiertaPara) {
    setAbiertaPara(actual)
    if (actual && tarjeta) {
      setForm(formDe(tarjeta))
      setFalta(null)
      setEliminando(false)
    }
  }
  // Al cambiar de tarjeta o cerrar, lo pendiente de la anterior se guarda ya.
  useEffect(() => { void flush() }, [actual, flush])
  useEffect(() => () => { void flush() }, [flush])

  const t = mostrada
  useContextoAsistente("ficha-kanban", {
    "Tarjeta Kanban abierta": open && tarjeta ? tarjeta.titulo : null,
    "Estado de la tarjeta": open && tarjeta ? tarjeta.estado : null,
    "Prioridad de la tarjeta": open && tarjeta ? tarjeta.prioridad : null,
    "Fecha límite de la tarjeta": open && tarjeta ? tarjeta.fecha_limite : null,
  })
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
  const estado = !eliminando && <SaveStatus status={falta ? "error" : autosave.status} error={falta ?? undefined} />

  return (
    <FichaLateral open={open && Boolean(t && form)} titulo={titulo} aside={estado} onClose={onClose}>
      {t && form && <>
        <ModalBody>
          {eliminando ? (
            <p className="text-body-md text-muted-foreground">Se eliminará «{t.titulo}» para todo el equipo. No se puede deshacer.</p>
          ) : (
            <div className="grid gap-6 dense:gap-4">
              {t.estado !== "concluido" && <KanbanBloqueo tarjeta={t} />}
              <div className="grid gap-4">
                <KanbanContenidoFields form={form} update={update} invalid={Boolean(falta)} tipos={tipos} />
              </div>
              <KanbanSeguimientoFields form={form} update={update} miembros={miembros} invalid={Boolean(falta)} />
            </div>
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
            secondaryAction={{ label: "Eliminar", icon: <Trash2 aria-hidden="true" />, onClick: () => setEliminando(true), variant: "ghost", destructive: true }}
          />
        )}
      </>}
    </FichaLateral>
  )
}
