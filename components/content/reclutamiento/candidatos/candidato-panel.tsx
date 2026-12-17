"use client"

import { useEffect, useState } from "react"
import { Copy, Ticket, Trash2 } from "lucide-react"
import { ModalBody, ModalFooter } from "@/components/ui/responsive-shell"
import { FichaLateral } from "@/components/content/ficha-lateral"
import { SaveStatus } from "@/components/ui/save-status"
import { hoyISO } from "@/lib/fechas"
import { useAutosave } from "@/lib/hooks/useAutosave"
import { useContextoAsistente } from "@/lib/asistente/contexto-pantalla"
import { etapaDe, validarCandidato, type Candidato, type DatosCandidato } from "@/lib/reclutamiento/candidatos"
import type { Reclutador } from "@/lib/reclutamiento/reclutadores"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { CandidatoCampos } from "./candidato-campos"
import { aDatos, Contratar } from "./candidato-record"
import { PaseEntrevista, usePaseEntrevista } from "./pase-entrevista"

type Vista = "ficha" | "pase" | "contratar" | "eliminar"
const TITULOS: Record<Exclude<Vista, "ficha">, string> = { pase: "Pase de entrevista", contratar: "Contratar", eliminar: "¿Eliminar candidato?" }

/** Prueba: la ficha del candidato en FichaLateral en lugar de RecordDialog; otra fila la cambia sin cerrarla. */
export function CandidatoPanel({ candidato, candidatos, reclutadores, open, onClose, onSave, onContratar, onDelete }: {
  candidato: Candidato | null
  candidatos: readonly Candidato[]
  reclutadores: readonly Reclutador[]
  open: boolean
  onClose: () => void
  onSave: (candidato: Candidato, datos: DatosCandidato) => Promise<boolean>
  onContratar: (candidato: Candidato, numero: string) => Promise<boolean>
  /** Solo para dev. */
  onDelete?: (candidato: Candidato) => Promise<boolean>
}) {
  // Mientras el panel se cierra sigue mostrando al último candidato.
  const [mostrado, setMostrado] = useState(candidato)
  if (candidato && candidato !== mostrado) setMostrado(candidato)
  const [datos, setDatos] = useState<DatosCandidato | null>(null)
  const [falta, setFalta] = useState<string | null>(null)
  const [vista, setVista] = useState<Vista>("ficha")
  const [borrando, setBorrando] = useState(false)
  const autosave = useAutosave<{ candidato: Candidato; datos: DatosCandidato }>(({ candidato: c, datos: d }) => onSave(c, d))
  const { flush } = autosave

  // Cada candidato que se abre parte de sus datos actuales, directo en sus campos.
  const actual = open ? candidato?.id ?? null : null
  const [abiertoPara, setAbiertoPara] = useState<string | null>(null)
  if (actual !== abiertoPara) {
    setAbiertoPara(actual)
    if (actual && candidato) {
      setDatos(aDatos(candidato))
      setFalta(null)
      setVista("ficha")
    }
  }
  // Al cambiar de candidato o cerrar, lo pendiente del anterior se guarda ya: el siguiente cambio lo reemplazaría.
  useEffect(() => { void flush() }, [actual, flush])
  useEffect(() => () => { void flush() }, [flush])

  const c = mostrado
  const etapa = c ? etapaDe(c.etapa) : null
  useContextoAsistente("ficha-candidato", {
    "Candidato abierto": open && candidato ? nombrePropio(candidato.nombre) : null,
    "Puesto del candidato": open && candidato ? candidato.puesto : null,
    "Etapa del candidato": open && candidato ? etapaDe(candidato.etapa).label : null,
    "Cita del candidato": open && candidato ? candidato.fecha_cita : null,
  })
  const reclutador = c ? reclutadores.find(r => r.id === c.reclutador_id) ?? null : null
  const pase = usePaseEntrevista(c, reclutador, open && vista === "pase")
  const titulo = vista === "ficha" ? (c ? nombrePropio(c.nombre) : "") : TITULOS[vista]

  const cambiar = (siguiente: DatosCandidato) => {
    if (!c) return
    // Contratado no se elige suelto: pasa a Contratar, que lo vincula con su empleado. Atrás deja la etapa como estaba.
    if (siguiente.etapa === "contratado" && c.etapa !== "contratado") { setVista("contratar"); return }
    setDatos(siguiente)
    const motivo = validarCandidato(siguiente, candidatos, hoyISO(), c.id)
    setFalta(motivo)
    if (motivo) autosave.reset()
    else autosave.schedule({ candidato: c, datos: siguiente })
  }

  const estado = vista === "ficha" && <SaveStatus status={falta ? "error" : autosave.status} error={falta ?? undefined} />

  const cuerpo = c && etapa && datos && <>
        <ModalBody>
          {vista === "ficha" && <CandidatoCampos datos={datos} onChange={cambiar} />}
          {vista === "pase" && <PaseEntrevista pase={pase} candidato={c} reclutador={reclutador} />}
          {vista === "contratar" && <Contratar candidato={c} onContratar={numero => onContratar(c, numero)} />}
          {vista === "eliminar" && (
            <p className="text-body-md text-muted-foreground">Se eliminará a {nombrePropio(c.nombre)} de la lista de candidatos. No se puede deshacer.</p>
          )}
        </ModalBody>
        {vista === "ficha" ? (
          <ModalFooter
            secondaryAction={onDelete ? { label: "Eliminar", icon: <Trash2 aria-hidden="true" />, onClick: () => setVista("eliminar"), variant: "ghost", destructive: true } : undefined}
            actions={[{ label: "Pase", icon: <Ticket aria-hidden="true" />, onClick: () => setVista("pase") }]}
          />
        ) : vista === "eliminar" && onDelete ? (
          <ModalFooter onCancel={() => setVista("ficha")} cancelLabel="Atrás" confirmLabel="Eliminar" confirmVariant="destructive" saving={borrando}
            onConfirm={async () => {
              autosave.reset()
              setBorrando(true)
              const borrado = await onDelete(c)
              setBorrando(false)
              if (borrado) onClose()
            }} />
        ) : vista === "pase" ? (
          <ModalFooter onCancel={() => setVista("ficha")} cancelLabel="Atrás"
            onConfirm={() => void pase.copiar()} confirmLabel="Copiar" confirmIcon={<Copy aria-hidden="true" />} confirmDisabled={!pase.imagen} />
        ) : (
          <ModalFooter onCancel={() => setVista("ficha")} cancelLabel="Atrás" />
        )}
      </>

  return (
    <FichaLateral open={open && Boolean(cuerpo)} titulo={titulo || "Ficha del candidato"} aside={estado} onClose={onClose}>
      {cuerpo}
    </FichaLateral>
  )
}
