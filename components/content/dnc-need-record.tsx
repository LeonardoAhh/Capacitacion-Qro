"use client"

import { useState } from "react"
import { ShieldCheck } from "lucide-react"
import { RecordDialog } from "@/components/ui/record-dialog"
import { RECORD_FIELDS_INLINE, RecordField } from "@/components/ui/record-field"
import { SaveStatus } from "@/components/ui/save-status"
import { useAutosave } from "@/lib/hooks/useAutosave"
import { puestosDeNecesidad, type DatosNecesidad, type DncCourse, type DncNecesidad, type DncPosition, type ProgramacionCurso } from "@/lib/dnc"
import { MESES } from "@/lib/plan-anual"
import { DncNeedAuthorizationStep, DncNeedDetailsStep, DncNeedIdentityStep } from "./dnc-need-steps"
import { faltaAutorizacion, faltaIdentidad, faltaJustificacion, formDeNecesidad, valorNecesidad } from "./dnc-need-dialog"

/**
 * Ficha de una necesidad DNC (RecordDialog, como la del empleado): abre en vista previa con todos
 * sus datos, autorización incluida. Al editar, necesidad, puestos, justificación y programación se
 * editan juntos y se guardan solos; la autorización es su propio apartado en el pie.
 */
export function DncNeedRecord({ necesidad, open, cursos, cursosLoading, cursosError, puestos, departmentName, programacionDe, onClose, onSave, onDelete }: {
  necesidad: DncNecesidad | null
  open: boolean
  cursos: DncCourse[]
  cursosLoading: boolean
  cursosError: string | null
  puestos: DncPosition[]
  departmentName: string
  /** Mes y tipo con los que el curso ya está en otras DNC del año. */
  programacionDe: (courseId: string) => ProgramacionCurso | null
  onClose: () => void
  /** Guarda sin aviso de éxito; devuelve false si falló (y ya avisó el error). */
  onSave: (necesidad: DncNecesidad, datos: DatosNecesidad) => Promise<boolean>
  /** Elimina la necesidad; devuelve false si falló (y ya avisó el error). */
  onDelete: (necesidad: DncNecesidad) => Promise<boolean>
}) {
  const [form, setForm] = useState<DatosNecesidad>(() => formDeNecesidad(necesidad))
  const [falta, setFalta] = useState<string | null>(null)
  const autosave = useAutosave<{ necesidad: DncNecesidad; datos: DatosNecesidad }>(({ necesidad: target, datos }) => onSave(target, datos))

  // Cada apertura parte de los datos actuales de la necesidad.
  const [openedFor, setOpenedFor] = useState<string | null>(open ? necesidad?.id ?? null : null)
  const currentKey = open ? necesidad?.id ?? null : null
  if (currentKey !== openedFor) {
    setOpenedFor(currentKey)
    if (open && necesidad) {
      setForm(formDeNecesidad(necesidad))
      setFalta(null)
      autosave.reset()
    }
  }

  if (!necesidad) return null

  const change = (next: DatosNecesidad) => {
    setForm(next)
    const motivo = faltaIdentidad(next) ?? faltaJustificacion(next) ?? faltaAutorizacion(next)
    setFalta(motivo)
    // Incompleta no se guarda: todos los campos del formato son obligatorios.
    if (motivo) autosave.reset()
    else autosave.schedule({ necesidad, datos: next })
  }
  // Al editar se respetan mes y tipo guardados: cambiar el curso no los mueve.
  const update = (field: keyof DatosNecesidad, value: string | number) => change({ ...form, [field]: valorNecesidad(field, value) })

  const close = () => {
    // Lo pendiente se guarda al cerrar, sin esperar la pausa.
    void autosave.flush()
    onClose()
  }

  const programacion = form.course_id ? programacionDe(form.course_id) : null
  const puestosNecesidad = puestosDeNecesidad(form, puestos, departmentName)
  const autorizacion = form.autorizacion === "autorizado" ? "Autorizado" : form.autorizacion === "no_autorizado" ? "No autorizado" : null

  return (
    <RecordDialog
      open={open}
      onClose={close}
      size="xl"
      title={necesidad.curso_nombre || "Necesidad"}
      status={<SaveStatus status={falta ? "error" : autosave.status} error={falta ?? undefined} />}
      preview={(
        <dl className={RECORD_FIELDS_INLINE}>
          <RecordField inline label="Necesidad">{form.necesidad}</RecordField>
          <RecordField inline label="Curso">{necesidad.curso_nombre}</RecordField>
          <RecordField inline label="Puestos">{Array.isArray(puestosNecesidad) ? puestosNecesidad.join(", ") : puestosNecesidad}</RecordField>
          <RecordField inline label="Función o actividad">{form.funcion_actividad}</RecordField>
          <RecordField inline label="Motivo">{form.motivo}</RecordField>
          <RecordField inline label="Beneficio">{form.beneficio}</RecordField>
          <RecordField inline label="Mes sugerido">{MESES[form.mes_sugerido - 1]}</RecordField>
          <RecordField inline label="Tipo">{form.tipo === "interno" ? "Interno" : "Externo"}</RecordField>
          <RecordField inline label="Autorización">{autorizacion ?? "Sin definir"}</RecordField>
          {form.autorizacion === "no_autorizado" && (
            <RecordField inline label="Motivo de no autorización">{form.motivo_no_autorizado}</RecordField>
          )}
        </dl>
      )}
      detail={(
        <div className="grid gap-5 dense:gap-4">
          <DncNeedIdentityStep form={form} onChange={update} cursos={cursos} cursosLoading={cursosLoading}
            cursosError={cursosError} puestos={puestos} departmentName={departmentName}
            onPositionsChange={positionIds => change({ ...form, position_ids: positionIds })} />
          <DncNeedDetailsStep form={form} onChange={update} programacion={programacion} />
        </div>
      )}
      sections={[{
        id: "autorizacion",
        title: "Autorización",
        icon: <ShieldCheck aria-hidden="true" />,
        content: <DncNeedAuthorizationStep form={form} onChange={update} />,
      }]}
      remove={{
        title: "¿Eliminar necesidad?",
        description: <p>Se eliminará «{necesidad.curso_nombre}» del reporte. No se puede deshacer.</p>,
        onConfirm: () => {
          // Lo que faltaba guardar ya no aplica: la necesidad se va.
          autosave.reset()
          return onDelete(necesidad)
        },
      }}
    />
  )
}
