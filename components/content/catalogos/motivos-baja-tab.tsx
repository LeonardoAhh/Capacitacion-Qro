"use client"

import { useCallback, useEffect, useId, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { HeaderSearch } from "@/components/ui/header-search"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { SkeletonList } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TabsToolbar } from "@/components/ui/tabs-toolbar"
import { useAlCambiar } from "@/lib/hooks/useAlCambiar"
import { useAutosave } from "@/lib/hooks/useAutosave"
import { SaveStatus } from "@/components/ui/save-status"
import { notify } from "@/lib/notify"
import { cargarMotivosBaja, guardarMotivoBaja, porTipo, type DatosMotivoBaja, type MotivoBaja } from "@/lib/reclutamiento/motivos-baja"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { BotonNuevo } from "./catalogo-partes"
import { recordado, recordar, useRecordado } from "@/lib/reclutamiento/memoria"
import { SectionTitle } from "@/components/ui/section-title"


/**
 * Motivos de baja (solo dev): los que se eligen al dar de baja en Plantilla, agrupados por tipo.
 * No se borran: desactivar los quita de la lista y las bajas ya registradas los conservan.
 */
export function MotivosBajaTab() {
  const [motivos, setMotivos] = useState<MotivoBaja[] | null>(() => recordado("motivos"))
  const [error, setError] = useState<string | null>(null)
  const [busqueda, setBusqueda] = useRecordado("motivos.busqueda", "")
  const [editando, setEditando] = useState<MotivoBaja | "nuevo" | null>(null)

  const cargar = useCallback(async () => {
    try {
      setMotivos(recordar("motivos", await cargarMotivosBaja()))
      setError(null)
    } catch (err) {
      setError(describeSupabaseError(err, "No se pudo cargar el catálogo de motivos"))
    }
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- cargar solo cambia el estado después de un await; el análisis no lo distingue.
  useEffect(() => { void cargar() }, [cargar])

  const q = busqueda.trim().toLowerCase()
  const grupos = porTipo((motivos ?? []).filter(m => !q || `${m.tipo} ${m.motivo}`.toLowerCase().includes(q)))
  const tipos = porTipo(motivos ?? []).map(([tipo]) => tipo)

  if (error) return <ErrorState fullScreen={false} title="No se pudo cargar el catálogo de motivos" description={error} primaryAction={{ label: "Reintentar", onClick: () => void cargar() }} />

  return (
    <div className="space-y-4">
      <TabsToolbar>
        <HeaderSearch label="Buscar motivo de baja" placeholder="Buscar motivo…" value={busqueda} onValueChange={setBusqueda} />
        <BotonNuevo label="Agregar motivo" onClick={() => setEditando("nuevo")} />
      </TabsToolbar>

      {!motivos ? <SkeletonList label="Cargando motivos de baja" /> : grupos.length === 0 ? (
        <EmptyState>{motivos.length === 0 ? "Aún no hay motivos de baja." : "Ningún motivo coincide con la búsqueda."}</EmptyState>
      ) : (
        <div className="space-y-6 dense:space-y-4">
          {grupos.map(([tipo, lista], indice) => (
            <section key={tipo} aria-labelledby={`motivos-tipo-${indice}`} className="space-y-2">
              <SectionTitle id={`motivos-tipo-${indice}`} count={lista.length}>{tipo}</SectionTitle>
              <Card className="min-w-0 overflow-hidden">
                <Table className="table-fixed">
                  <caption className="sr-only">Motivos de {tipo}</caption>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead scope="col">Motivo</TableHead>
                      <TableHead scope="col" className="w-28">Estado</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {lista.map(m => (
                      <TableRow key={m.id} marca={JSON.stringify(m)} className="cursor-pointer" onClick={() => setEditando(m)}>
                        <TableCell>
                          <button type="button" onClick={event => { event.stopPropagation(); setEditando(m) }}
                            className="block w-full truncate rounded-md text-left text-label-sm text-foreground">
                            {m.motivo}
                          </button>
                        </TableCell>
                        <TableCell>{m.activo ? <Badge variant="success" size="sm">Activo</Badge> : <Badge variant="secondary" size="sm">Inactivo</Badge>}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>
            </section>
          ))}
        </div>
      )}

      <MotivoBajaDialog motivo={editando} tipos={tipos} siguienteOrden={Math.max(0, ...(motivos ?? []).map(m => m.orden)) + 1}
        onClose={() => setEditando(null)} onGuardado={cargar} />
    </div>
  )
}

function MotivoBajaDialog({ motivo, tipos, siguienteOrden, onClose, onGuardado }: {
  motivo: MotivoBaja | "nuevo" | null
  /** Tipos que ya existen, para sugerirlos. */
  tipos: readonly string[]
  siguienteOrden: number
  onClose: () => void
  onGuardado: () => Promise<void>
}) {
  const id = useId()
  const nuevo = motivo === "nuevo"
  const [datos, setDatos] = useState<DatosMotivoBaja>({ tipo: "", motivo: "", activo: true })
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  // Edición: como las fichas, cada cambio se guarda solo; sin botón Guardar.
  const autosave = useAutosave<DatosMotivoBaja>(async valor => {
    if (nuevo || !motivo) return false
    const fallo = await guardarMotivoBaja(motivo.id, valor, siguienteOrden)
    setError(fallo)
    if (!fallo) await onGuardado()
    return !fallo
  })

  useAlCambiar(motivo, actual => {
    if (!actual) return
    setDatos(actual === "nuevo" ? { tipo: tipos[0] ?? "", motivo: "", activo: true } : { tipo: actual.tipo, motivo: actual.motivo, activo: actual.activo })
    setError(null)
    autosave.reset()
  })

  const cambiar = (cambios: Partial<DatosMotivoBaja>) => {
    const siguiente = { ...datos, ...cambios }
    setDatos(siguiente)
    if (nuevo) { setError(null); return }
    const falta = !siguiente.tipo.trim() ? "Falta el tipo de baja" : !siguiente.motivo.trim() ? "Falta el motivo" : null
    setError(falta)
    if (falta) autosave.reset()
    else autosave.schedule(siguiente)
  }

  const cerrar = () => {
    void autosave.flush()
    onClose()
  }

  async function guardar() {
    setGuardando(true)
    const fallo = await guardarMotivoBaja(null, datos, siguienteOrden)
    setGuardando(false)
    if (fallo) { setError(fallo); return }
    notify.success("Motivo agregado")
    await onGuardado()
    onClose()
  }

  // Edición: el título es el registro, como en las fichas.
  const titulo = nuevo || !motivo ? "Agregar motivo de baja" : motivo.motivo

  return (
    <ResponsiveShell open={motivo !== null} onClose={cerrar} size="sm" title={titulo}>
      <ModalHeader title={titulo} onClose={cerrar}
        aside={nuevo ? undefined : <SaveStatus status={error ? "error" : autosave.status} error={error ?? undefined} />} />
      <ModalBody className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor={`${id}-tipo`}>Tipo de baja</Label>
          <Input id={`${id}-tipo`} list={`${id}-tipos`} autoComplete="off" maxLength={60} value={datos.tipo}
            onChange={event => cambiar({ tipo: event.target.value })} />
          <datalist id={`${id}-tipos`}>{tipos.map(t => <option key={t} value={t} />)}</datalist>
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${id}-motivo`}>Motivo</Label>
          <Input id={`${id}-motivo`} autoComplete="off" maxLength={120} value={datos.motivo}
            onChange={event => cambiar({ motivo: event.target.value })} />
        </div>
        {!nuevo && (
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <Label htmlFor={`${id}-activo`} className="cursor-pointer">Activo</Label>
              <p id={`${id}-activo-ayuda`} className="mt-1 text-body-sm text-muted-foreground">Apagado: ya no se ofrece al dar de baja; las bajas registradas lo conservan.</p>
            </div>
            <Switch id={`${id}-activo`} checked={datos.activo} onCheckedChange={activo => cambiar({ activo })} aria-describedby={`${id}-activo-ayuda`} />
          </div>
        )}
        {nuevo && error && <p role="alert" className="text-body-sm text-destructive">{error}</p>}
      </ModalBody>
      {nuevo && <ModalFooter onCancel={onClose} onConfirm={() => void guardar()} confirmLabel="Agregar" saving={guardando} />}
    </ResponsiveShell>
  )
}
