"use client"

import { useEffect, useRef, useState } from "react"
import { HeartPulse, ShieldAlert } from "lucide-react"
import { RecordDialog } from "@/components/ui/record-dialog"
import { SaveStatus } from "@/components/ui/save-status"
import { useAutosave } from "@/lib/hooks/useAutosave"
import type { Accidente, DatosAccidente } from "@/lib/salud-ocupacional"
import { AccidenteAtencion } from "./accidente-atencion"
import { AccidenteClasificacion } from "./accidente-clasificacion"
import { AccidenteHecho } from "./accidente-dialog"
import { aDatos, errorDelPaso, formularioInicial, type FormularioAccidente } from "./accidente-form"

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


  return (
    <RecordDialog
      open={open}
      onClose={close}
      title={`Accidente de ${accidente.colaborador}`}
      status={<SaveStatus status={falta ? "error" : autosave.status} error={falta ?? undefined} />}
      detail={<div className="grid gap-6 dense:gap-4"><AccidenteHecho form={form} cambiar={cambiar} invalid={Boolean(falta)} /></div>}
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
