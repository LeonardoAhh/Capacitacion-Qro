"use client"

import { useState } from "react"
import { Copy, Ticket, UserCheck } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Cajetin } from "@/components/ui/cajetin"
import { Button } from "@/components/ui/button"
import { Combobox, type ComboboxOption } from "@/components/ui/combobox"
import { Field } from "@/components/ui/field"
import { formatDiaCompleto } from "@/components/ui/month-calendar"
import { RecordDialog, type RecordDialogSection } from "@/components/ui/record-dialog"
import { RECORD_FIELDS_INLINE, RecordField } from "@/components/ui/record-field"
import { SaveStatus } from "@/components/ui/save-status"
import { searchEmployees } from "@/lib/desempeno/evaluator-assignments"
import { notify } from "@/lib/notify"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { hoyISO } from "@/lib/fechas"
import { useAutosave } from "@/lib/hooks/useAutosave"
import { etapaDe, formatoTelefono, validarCandidato, type Candidato, type DatosCandidato } from "@/lib/reclutamiento/candidatos"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import type { Reclutador } from "@/lib/reclutamiento/reclutadores"
import { CandidatoCampos } from "./candidato-campos"
import { PaseEntrevista, usePaseEntrevista } from "./pase-entrevista"

export const aDatos = ({ id: _id, fecha_contratacion: _f, numero_empleado: _n, ...datos }: Candidato): DatosCandidato => datos

/** Vincula al candidato con el empleado que ya se dio de alta en Plantilla o Nuevo ingreso. */
export function Contratar({ candidato, onContratar }: { candidato: Candidato; onContratar: (numero: string) => Promise<boolean> }) {
  const [opciones, setOpciones] = useState<ComboboxOption[]>([])
  const [buscando, setBuscando] = useState(false)
  const [numero, setNumero] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  const buscar = async (texto: string) => {
    if (texto.trim().length < 2) { setOpciones([]); return }
    setBuscando(true)
    try {
      const encontrados = await searchEmployees(texto.trim())
      setOpciones(encontrados.map(e => ({ value: e.numero, label: `${e.numero} · ${nombrePropio(e.nombre)}`, description: e.puesto ? nombrePropio(e.puesto) : undefined })))
    } catch (err) {
      notify.error(describeSupabaseError(err, "No se pudo buscar"))
    } finally {
      setBuscando(false)
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-body-md text-muted-foreground">
        Elige al empleado con el que quedó {nombrePropio(candidato.nombre)}. Pasa a Contratado con su número y su fecha de ingreso.
      </p>
      <Field label="Empleado">
        <Combobox id="contratar-empleado" modal options={opciones} value={numero} onSelect={setNumero}
          placeholder="Busca por número o nombre" searchLabel="Buscar empleado" idleLabel="Escribe al menos 2 letras o números."
          onQueryChange={texto => void buscar(texto)} loading={buscando} />
      </Field>
      <Button type="button" disabled={!numero || guardando} onClick={async () => {
        if (!numero) return
        setGuardando(true)
        await onContratar(numero)
        setGuardando(false)
      }}>
        <UserCheck aria-hidden="true" />Contratar
      </Button>
    </div>
  )
}

/**
 * Ficha del candidato (RecordDialog): abre en vista previa; Editar pasa a los campos, que se guardan
 * solos al estar completos. Contratar lo vincula con su empleado. Eliminar, solo dev.
 */
export function CandidatoRecord({ candidato, candidatos, reclutadores, open, onClose, onSave, onContratar, onDelete }: {
  candidato: Candidato | null
  candidatos: readonly Candidato[]
  reclutadores: readonly Reclutador[]
  open: boolean
  onClose: () => void
  /** Guarda sin aviso de éxito; devuelve false si falló (y ya avisó el error). */
  onSave: (candidato: Candidato, datos: DatosCandidato) => Promise<boolean>
  onContratar: (candidato: Candidato, numero: string) => Promise<boolean>
  /** Solo para dev. */
  onDelete?: (candidato: Candidato) => Promise<boolean>
}) {
  const [datos, setDatos] = useState<DatosCandidato | null>(() => candidato && aDatos(candidato))
  const [falta, setFalta] = useState<string | null>(null)
  const autosave = useAutosave<{ candidato: Candidato; datos: DatosCandidato }>(({ candidato: c, datos: d }) => onSave(c, d))
  const reclutador = reclutadores.find(r => r.id === candidato?.reclutador_id) ?? null
  // RecordDialog no avisa qué apartado está abierto: el pase se genera mientras la ficha está abierta.
  const pase = usePaseEntrevista(candidato, reclutador, open)

  // Cada apertura parte de los datos actuales del candidato.
  const [abiertoPara, setAbiertoPara] = useState<string | null>(open ? candidato?.id ?? null : null)
  const actual = open ? candidato?.id ?? null : null
  if (actual !== abiertoPara) {
    setAbiertoPara(actual)
    if (open && candidato) {
      setDatos(aDatos(candidato))
      setFalta(null)
      autosave.reset()
    }
  }

  if (!candidato || !datos) return null

  const cambiar = (siguiente: DatosCandidato) => {
    setDatos(siguiente)
    const motivo = validarCandidato(siguiente, candidatos, hoyISO(), candidato.id)
    setFalta(motivo)
    if (motivo) autosave.reset()
    else autosave.schedule({ candidato, datos: siguiente })
  }

  const close = () => {
    void autosave.flush()
    onClose()
  }

  const etapa = etapaDe(candidato.etapa)
  const ubicacion = [candidato.departamento, candidato.area].filter(Boolean).map(t => nombrePropio(t!)).join(" › ")
  const apartados: RecordDialogSection[] = [
    { id: "pase", title: "Pase de entrevista", label: "Pase", icon: <Ticket aria-hidden="true" />, content: <PaseEntrevista pase={pase} candidato={candidato} reclutador={reclutador} />,
      action: { label: "Copiar", icon: <Copy aria-hidden="true" />, onClick: () => void pase.copiar(), disabled: !pase.imagen } },
    ...(candidato.etapa === "contratado" ? [] : [{
      id: "contratar", title: "Contratar", icon: <UserCheck aria-hidden="true" />,
      content: <Contratar candidato={candidato} onContratar={numero => onContratar(candidato, numero)} />,
    }]),
  ]

  return (
    <RecordDialog
      open={open}
      onClose={close}
      title={nombrePropio(candidato.nombre)}
      status={<SaveStatus status={falta ? "error" : autosave.status} error={falta ?? undefined} />}
      preview={(
        <div className="space-y-4">
          <Cajetin>
            <RecordField label="Etapa"><Badge variant={etapa.variant} size="sm">{etapa.label}</Badge></RecordField>
            <RecordField label="Puesto">{nombrePropio(candidato.puesto)}</RecordField>
            <RecordField label="Entrevista">{candidato.fecha_cita ? formatDiaCompleto(candidato.fecha_cita) : null}</RecordField>
            <RecordField label="Reclutador">{reclutador ? nombrePropio(reclutador.nombre) : "Sin asignar"}</RecordField>
          </Cajetin>
          <dl className={RECORD_FIELDS_INLINE}>
            <RecordField inline label="Área">{ubicacion || null}</RecordField>
            <RecordField inline label="Teléfono">{candidato.telefono ? formatoTelefono(candidato.telefono) : null}</RecordField>
            <RecordField inline label="Fuente">{candidato.fuente}</RecordField>
            {candidato.numero_empleado && (
              <RecordField inline label="Contratado">
                #{candidato.numero_empleado}{candidato.fecha_contratacion ? ` · ${formatDiaCompleto(candidato.fecha_contratacion)}` : ""}
              </RecordField>
            )}
          </dl>
        </div>
      )}
      previewSections={apartados}
      detail={<CandidatoCampos datos={datos} onChange={cambiar} />}
      remove={onDelete && {
        title: "¿Eliminar candidato?",
        description: <p>Se eliminará a {nombrePropio(candidato.nombre)} de la lista de candidatos. No se puede deshacer.</p>,
        onConfirm: () => {
          autosave.reset()
          return onDelete(candidato)
        },
      }}
    />
  )
}
