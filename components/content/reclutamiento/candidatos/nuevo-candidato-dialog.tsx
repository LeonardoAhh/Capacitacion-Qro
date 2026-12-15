"use client"

import { useState } from "react"
import { ModalViews } from "@/components/ui/modal-views"
import { InlineError } from "@/components/ui/alert"
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { hoyISO } from "@/lib/fechas"
import { useAlCambiar } from "@/lib/hooks/useAlCambiar"
import { DESKTOP_QUERY, useMediaQuery } from "@/lib/hooks/useMediaQuery"
import { notify } from "@/lib/notify"
import { crearCandidato } from "@/lib/reclutamiento/candidatos-datos"
import { validarCandidato, type Candidato, type DatosCandidato } from "@/lib/reclutamiento/candidatos"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { CandidatoCampos } from "./candidato-campos"

type Paso = 1 | 2 | 3

const vacio = (): DatosCandidato => ({
  nombre: "", telefono: null, email: null, fuente: null, departamento: null, area: null, puesto: "",
  etapa: "entrevista", reclutador_id: null, fecha_aplicacion: hoyISO(), fecha_cita: null,
})

const SUBTITULO: Record<Paso, string> = { 1: "Contacto", 2: "Puesto", 3: "Seguimiento y cita" }

/** En escritorio, un solo formulario; en el teléfono, un asistente de 3 pasos en el mismo modal. */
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
  const [paso, setPaso] = useState<Paso>(1)
  // 1: avanza (entra desde la derecha); -1: regresa.
  const [direccion, setDireccion] = useState(1)
  const porPasos = !useMediaQuery(DESKTOP_QUERY)

  useAlCambiar(open, abierto => {
    if (!abierto) return
    setDatos(vacio())
    setError(null)
    setPaso(1)
  })

  function irA(siguiente: Paso) {
    setError(null)
    setDireccion(siguiente > paso ? 1 : -1)
    setPaso(siguiente)
  }

  function continuar() {
    const problema = validarCandidato(datos, candidatos, hoyISO(), undefined, paso)
    if (problema) { setError(problema); return }
    irA((paso + 1) as Paso)
  }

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

  const cambiar = (cambios: DatosCandidato) => { setDatos(cambios); setError(null) }
  const aviso = <InlineError>{error}</InlineError>

  if (porPasos) {
    return (
      <ResponsiveShell open={open} onClose={onClose} size="md" title="Nuevo candidato" description={SUBTITULO[paso]}>
        <ModalHeader title="Nuevo candidato" subtitle={SUBTITULO[paso]} step={{ current: paso, total: 3 }} onClose={onClose} />
        <ModalViews view={`paso-${paso}`} direction={direccion} focusOnEnter>
          <div className="space-y-4">
            <CandidatoCampos datos={datos} onChange={cambiar} paso={paso} />
            {aviso}
          </div>
        </ModalViews>
        <ModalFooter onCancel={paso === 1 ? onClose : () => irA((paso - 1) as Paso)} cancelLabel={paso === 1 ? "Cancelar" : "Atrás"}
          onConfirm={paso === 3 ? () => void guardar() : continuar} confirmLabel={paso === 3 ? "Agregar candidato" : "Continuar"} saving={guardando} />
      </ResponsiveShell>
    )
  }

  return (
    <ResponsiveShell open={open} onClose={onClose} size="md" title="Nuevo candidato" description="Datos de contacto, puesto y cita de entrevista">
      <ModalHeader title="Nuevo candidato" subtitle="Datos de contacto, puesto y cita de entrevista" onClose={onClose} />
      <ModalBody className="space-y-4">
        <CandidatoCampos datos={datos} onChange={cambiar} />
        {aviso}
      </ModalBody>
      <ModalFooter onCancel={onClose} onConfirm={() => void guardar()} confirmLabel="Agregar candidato" saving={guardando} />
    </ResponsiveShell>
  )
}
