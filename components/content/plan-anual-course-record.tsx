"use client"

import { RECORD_FIELDS_INLINE, RecordField } from "@/components/ui/record-field"
import { useState } from "react"
import { RecordDialog } from "@/components/ui/record-dialog"
import { SaveStatus } from "@/components/ui/save-status"
import { useAutosave } from "@/lib/hooks/useAutosave"
import { MESES, nombreCursoPlan, type CursoPlan, type DatosCurso } from "@/lib/plan-anual"
import {
  cursoPlanForm, datosDeCurso, faltaEnCurso, PlanAnualCourseFields, type CatalogoCursos, type CursoPlanForm,
} from "./plan-anual-course-dialog"

/**
 * Ficha del curso del plan anual (RecordDialog, como la del empleado): quien edita cambia los
 * campos y se guardan solos tras una pausa; quien consulta ve los datos. Eliminar va en el pie.
 */
export function PlanAnualCourseRecord({ curso, open, canEdit, catalog, catalogLoading, catalogError, onClose, onSave, onDelete }: CatalogoCursos & {
  curso: CursoPlan | null
  open: boolean
  canEdit: boolean
  onClose: () => void
  /** Guarda sin aviso de éxito; devuelve false si falló (y ya avisó el error). */
  onSave: (curso: CursoPlan, datos: DatosCurso) => Promise<boolean>
  /** Elimina el curso; devuelve false si falló (y ya avisó el error). */
  onDelete: (curso: CursoPlan) => Promise<boolean>
}) {
  const [form, setForm] = useState<CursoPlanForm>(() => cursoPlanForm(curso))
  const [falta, setFalta] = useState<string | null>(null)
  const autosave = useAutosave<{ curso: CursoPlan; datos: DatosCurso }>(({ curso: target, datos }) => onSave(target, datos))

  // Cada apertura parte de los datos actuales del curso.
  const [openedFor, setOpenedFor] = useState<string | null>(open ? curso?.id ?? null : null)
  const currentKey = open ? curso?.id ?? null : null
  if (currentKey !== openedFor) {
    setOpenedFor(currentKey)
    if (open && curso) {
      setForm(cursoPlanForm(curso))
      setFalta(null)
      autosave.reset()
    }
  }

  if (!curso) return null

  const change = (next: CursoPlanForm) => {
    setForm(next)
    const motivo = faltaEnCurso(next, catalog)
    setFalta(motivo)
    const datos = datosDeCurso(next, catalog)
    // Incompleto no se guarda: los tres campos son obligatorios.
    if (motivo || !datos) autosave.reset()
    else autosave.schedule({ curso, datos })
  }

  const close = () => {
    // Lo pendiente se guarda al cerrar, sin esperar la pausa.
    void autosave.flush()
    onClose()
  }

  const mes = `${MESES[curso.mes - 1]} ${curso.anio}`

  return (
    <RecordDialog
      open={open}
      onClose={close}
      size="sm"
      title={nombreCursoPlan(curso)}
      status={canEdit ? <SaveStatus status={falta ? "error" : autosave.status} error={falta ?? undefined} /> : undefined}
      preview={(
        <dl className={RECORD_FIELDS_INLINE}>
          <RecordField inline label="Mes">{mes}</RecordField>
          <RecordField inline label="Tipo de curso">{curso.tipo === "interno" ? "Interno" : "Externo"}</RecordField>
          <RecordField inline label="Área que solicita">{curso.area_solicitante}</RecordField>
          <RecordField inline label="Aplica para">{curso.aplica_para}</RecordField>
        </dl>
      )}
      detail={canEdit ? (
        <PlanAnualCourseFields curso={curso} form={form} onChange={change}
          catalog={catalog} catalogLoading={catalogLoading} catalogError={catalogError} />
      ) : undefined}
      remove={canEdit ? {
        title: "¿Eliminar curso?",
        description: <p>Se eliminará «{nombreCursoPlan(curso)}» de {mes}. No se puede deshacer.</p>,
        onConfirm: () => {
          // Lo que faltaba guardar ya no aplica: el curso se va.
          autosave.reset()
          return onDelete(curso)
        },
      } : undefined}
    />
  )
}
