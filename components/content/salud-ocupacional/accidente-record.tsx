"use client"

import { useEffect, useRef, useState } from "react"
import { cn } from "@/lib/utils"
import { HeartPulse, ShieldAlert } from "lucide-react"
import { formatDiaCompleto } from "@/components/ui/month-calendar"
import { RecordDialog } from "@/components/ui/record-dialog"
import { RECORD_FIELDS_INLINE, RecordField } from "@/components/ui/record-field"
import { SaveStatus } from "@/components/ui/save-status"
import { useAutosave } from "@/lib/hooks/useAutosave"
import { ATENCIONES, SEGUIMIENTO, SEVERIDADES, type Accidente, type DatosAccidente } from "@/lib/salud-ocupacional"
import { AccidenteAtencion } from "./accidente-atencion"
import { AccidenteClasificacion } from "./accidente-clasificacion"
import { AccidenteHecho } from "./accidente-dialog"
import { aDatos, errorDelPaso, FECHA_ACCIDENTE_LABEL, formularioInicial, type FormularioAccidente } from "./accidente-form"

/** Lo que impide guardar en cualquiera de las tres partes, o null si está completo. */
const faltaEn = (form: FormularioAccidente) => errorDelPaso(form, 1) ?? errorDelPaso(form, 2) ?? errorDelPaso(form, 3)

/**
 * Ficha del accidente (RecordDialog, como la del empleado): abre en vista previa con lo ocurrido,
 * la clasificación y la atención. Al editar, qué ocurrió va en el detalle y Clasificación y Atención
 * son apartados en el pie. Todo se guarda solo y Eliminar va a la izquierda.
 */
export function AccidenteRecord({ accidente, open, onClose, onSave, onDelete }: {
  accidente: Accidente | null
  open: boolean
  onClose: () => void
  /** Guarda sin aviso de éxito; devuelve false si falló (y ya avisó el error). */
  onSave: (accidente: Accidente, datos: DatosAccidente) => Promise<boolean>
  /** Elimina el accidente; devuelve false si falló (y ya avisó el error). */
  onDelete: (accidente: Accidente) => Promise<boolean>
}) {
  const [form, setForm] = useState<FormularioAccidente | null>(() => accidente && formularioInicial(accidente, accidente.fecha))
  const [falta, setFalta] = useState<string | null>(null)
  // Un mismo clic puede cambiar varios campos seguidos (desmarcar un paso del seguimiento
  // desmarca los siguientes): cada cambio parte del valor más reciente, no del de este render.
  const latest = useRef(form)
  useEffect(() => { latest.current = form }, [form])
  const autosave = useAutosave<{ accidente: Accidente; datos: DatosAccidente }>(({ accidente: target, datos }) => onSave(target, datos))

  // Cada apertura parte de los datos actuales del accidente.
  const [openedFor, setOpenedFor] = useState<string | null>(open ? accidente?.id ?? null : null)
  const currentKey = open ? accidente?.id ?? null : null
  if (currentKey !== openedFor) {
    setOpenedFor(currentKey)
    if (open && accidente) {
      setForm(formularioInicial(accidente, accidente.fecha))
      setFalta(null)
      autosave.reset()
    }
  }

  if (!accidente || !form) return null

  function cambiar<K extends keyof FormularioAccidente>(key: K, value: FormularioAccidente[K]) {
    if (!accidente || !latest.current) return
    const next = { ...latest.current, [key]: value }
    latest.current = next
    setForm(next)
    const motivo = faltaEn(next)
    setFalta(motivo)
    // Incompleto no se guarda: se avisa en el encabezado.
    if (motivo || !next.empleado || !next.severidad) autosave.reset()
    else autosave.schedule({ accidente, datos: aDatos(next, next.empleado, next.severidad) })
  }

  const close = () => {
    // Lo pendiente se guarda al cerrar, sin esperar la pausa.
    void autosave.flush()
    onClose()
  }

  const siNo = (valor: boolean | null) => valor === null ? null : valor ? "Sí" : "No"
  const atenciones = ATENCIONES.filter(item => accidente.atenciones.includes(item.value))
  // Pasos de seguimiento de la clínica o el IMSS, con los ya cumplidos marcados.
  const pasos = atenciones.flatMap(item => SEGUIMIENTO[item.value] ?? [])

  return (
    <RecordDialog
      open={open}
      onClose={close}
      title={`Accidente de ${accidente.colaborador}`}
      status={<SaveStatus status={falta ? "error" : autosave.status} error={falta ?? undefined} />}
      preview={(
        <div className="grid gap-4">
          {accidente.descripcion && (
            <p className="whitespace-pre-line break-words text-body-md text-foreground">{accidente.descripcion}</p>
          )}
          <dl className={cn(RECORD_FIELDS_INLINE, accidente.descripcion && "border-t border-border pt-4")}>
            <RecordField inline label={FECHA_ACCIDENTE_LABEL}>{formatDiaCompleto(accidente.fecha)}</RecordField>
            <RecordField inline label="Colaborador">#{accidente.numeroEmpleado} · {accidente.colaborador}</RecordField>
            <RecordField inline label="Severidad">{SEVERIDADES.find(item => item.value === accidente.severidad)?.label}</RecordField>
            <RecordField inline label="Riesgo de trabajo">{siNo(accidente.riesgoTrabajo)}</RecordField>
            {accidente.riesgoTrabajo && (
              <RecordField inline label="Incapacidad">
                {accidente.incapacidad ? `Sí · ${accidente.diasIncapacidad ?? 0} días` : siNo(accidente.incapacidad)}
              </RecordField>
            )}
            <RecordField inline label="Reporte de incidente">{accidente.reporteGenerado ? "Generado" : "Pendiente"}</RecordField>
            <RecordField inline label="Atención">{atenciones.length ? atenciones.map(item => item.label).join(", ") : "Sin atención"}</RecordField>
            {accidente.atenciones.includes("servicio_medico") && (
              <RecordField inline label="Reposo">
                {accidente.diasReposo ? `${accidente.diasReposo} días${accidente.reposoConGoce === null ? "" : accidente.reposoConGoce ? " con goce" : " sin goce"}` : null}
              </RecordField>
            )}
            {pasos.map(paso => (
              <RecordField inline key={paso.key} label={paso.label}>{accidente[paso.key] ? "Hecho" : "Pendiente"}</RecordField>
            ))}
          </dl>
        </div>
      )}
      detail={<div className="grid gap-5"><AccidenteHecho form={form} cambiar={cambiar} invalid={Boolean(falta)} /></div>}
      sections={[
        { id: "clasificacion", title: "Clasificación", icon: <ShieldAlert aria-hidden="true" />, content: <AccidenteClasificacion form={form} cambiar={cambiar} /> },
        { id: "atencion", title: "Atención", icon: <HeartPulse aria-hidden="true" />, content: <AccidenteAtencion form={form} cambiar={cambiar} /> },
      ]}
      remove={{
        title: "¿Eliminar accidente?",
        description: <p>Se eliminará el accidente de {accidente.colaborador}. No se puede deshacer.</p>,
        onConfirm: () => {
          // Lo que faltaba guardar ya no aplica: el accidente se va.
          autosave.reset()
          return onDelete(accidente)
        },
      }}
    />
  )
}
