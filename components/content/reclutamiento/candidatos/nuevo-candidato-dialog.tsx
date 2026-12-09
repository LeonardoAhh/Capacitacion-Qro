"use client"

import { useState } from "react"
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { hoyISO } from "@/lib/fechas"
import { useAlCambiar } from "@/lib/hooks/useAlCambiar"
import { notify } from "@/lib/notify"
import { crearCandidato } from "@/lib/reclutamiento/candidatos-datos"
import { validarCandidato, type Candidato, type DatosCandidato } from "@/lib/reclutamiento/candidatos"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { CandidatoCampos } from "./candidato-campos"

const vacio = (): DatosCandidato => ({
  nombre: "", telefono: null, email: null, fuente: null, departamento: null, area: null, puesto: "",
  etapa: "entrevista", reclutador_id: null, fecha_aplicacion: hoyISO(), fecha_cita: null,
})

export function NuevoCandidatoDialog({ open, candidatos, onClose, onCreado }: {
  open: boolean
  /** Para avisar si el teléfono ya lo tiene otro candidato. */
  candidatos: readonly Candidato[]
  onClose: () => void
  onCreado: (candidato: Candidato) => void
}) {
  const [datos, setDatos] = useState<DatosCandidato>(vacio)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  useAlCambiar(open, abierto => {
    if (!abierto) return
    setDatos(vacio())
    setError(null)
  })

  async function guardar() {
    const problema = validarCandidato(datos, candidatos, hoyISO())
    if (problema) { setError(problema); return }
    setGuardando(true)
    try {
      onCreado(await crearCandidato(datos))
      notify.success("Candidato agregado")
      onClose()
    } catch (err) {
      setError(describeSupabaseError(err, "No se pudo agregar al candidato"))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <ResponsiveShell open={open} onClose={onClose} size="md" title="Nuevo candidato" description="Datos de contacto, puesto y cita de entrevista">
      <ModalHeader title="Nuevo candidato" subtitle="Datos de contacto, puesto y cita de entrevista" onClose={onClose} />
      <ModalBody className="space-y-4">
        <CandidatoCampos datos={datos} onChange={cambios => { setDatos(cambios); setError(null) }} />
        {error && <p role="alert" className="text-body-sm text-destructive">{error}</p>}
      </ModalBody>
      <ModalFooter onCancel={onClose} onConfirm={() => void guardar()} confirmLabel="Agregar candidato" saving={guardando} />
    </ResponsiveShell>
  )
}
