"use client"

import { useCallback, useEffect, useId, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { PersonNameInput } from "@/components/ui/employee-inputs"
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
import { nombreEnPase } from "@/lib/reclutamiento/pase-entrevista"
import { guardarReclutador, listarReclutadoresAdmin, type DatosReclutador, type ReclutadorAdmin } from "@/lib/reclutamiento/reclutadores"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { BotonNuevo } from "./catalogo-partes"
import { recordado, recordar, useRecordado } from "@/lib/reclutamiento/memoria"

const NUEVO: DatosReclutador = { nombre: "", nombre_corto: "", nombre_pase: null, en_metricas: true, activo: true }

/**
 * Reclutadores (solo dev): quién aparece para elegir en Candidatos y en la ficha del empleado, si
 * cuenta en Indicadores y cómo sale en el pase de entrevista. No se borran: desactivar los quita de
 * las listas y conserva su historial.
 */
export function ReclutadoresTab() {
  const [reclutadores, setReclutadores] = useState<ReclutadorAdmin[] | null>(() => recordado("reclutadores"))
  const [error, setError] = useState<string | null>(null)
  const [busqueda, setBusqueda] = useRecordado("reclutadores.busqueda", "")
  // null = cerrado; "nuevo" = alta; o el reclutador que se edita.
  const [editando, setEditando] = useState<ReclutadorAdmin | "nuevo" | null>(null)

  const cargar = useCallback(async () => {
    try {
      setReclutadores(recordar("reclutadores", await listarReclutadoresAdmin()))
      setError(null)
    } catch (err) {
      setError(describeSupabaseError(err, "No se pudieron cargar los reclutadores"))
    }
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- cargar solo cambia el estado después de un await; el análisis no lo distingue.
  useEffect(() => { void cargar() }, [cargar])

  const q = busqueda.trim().toLowerCase()
  const filas = (reclutadores ?? [])
    .filter(r => !q || [r.nombre, r.nombre_corto, r.nombre_pase].some(t => t?.toLowerCase().includes(q)))
    // Activos primero.
    .sort((a, b) => Number(b.activo) - Number(a.activo) || a.nombre.localeCompare(b.nombre, "es"))

  if (error) return <ErrorState fullScreen={false} title="No se pudieron cargar los reclutadores" description={error} primaryAction={{ label: "Reintentar", onClick: () => void cargar() }} />

  return (
    <div className="space-y-4">
      <TabsToolbar>
        <HeaderSearch label="Buscar reclutador" placeholder="Buscar reclutador…" value={busqueda} onValueChange={setBusqueda} />
        <BotonNuevo label="Agregar reclutador" onClick={() => setEditando("nuevo")} />
      </TabsToolbar>

      {!reclutadores ? <SkeletonList label="Cargando reclutadores" /> : filas.length === 0 ? (
        <EmptyState>{reclutadores.length === 0 ? "Aún no hay reclutadores." : "Ningún reclutador coincide con la búsqueda."}</EmptyState>
      ) : (
        <Card className="min-w-0 overflow-hidden">
          <Table className="table-fixed">
            <caption className="sr-only">Reclutadores</caption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Nombre</TableHead>
                <TableHead scope="col" className="hidden w-36 sm:table-cell">Nombre corto</TableHead>
                <TableHead scope="col" className="hidden lg:table-cell">En el pase</TableHead>
                <TableHead scope="col" className="hidden w-32 md:table-cell">Indicadores</TableHead>
                <TableHead scope="col" className="w-28">Estado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filas.map(r => (
                <TableRow key={r.id} marca={JSON.stringify(r)} className="cursor-pointer" onClick={() => setEditando(r)}>
                  <TableCell>
                    <button type="button" onClick={event => { event.stopPropagation(); setEditando(r) }}
                      className="block w-full truncate rounded-md text-left text-label-sm text-foreground">
                      {nombrePropio(r.nombre)}
                    </button>
                    <span className="block truncate text-body-sm text-muted-foreground sm:hidden">{r.nombre_corto}</span>
                  </TableCell>
                  <TableCell className="hidden truncate text-body-sm sm:table-cell">{r.nombre_corto}</TableCell>
                  <TableCell className="hidden truncate text-body-sm text-muted-foreground lg:table-cell">{nombreEnPase(r.nombre_pase, nombrePropio(r.nombre))}</TableCell>
                  <TableCell className="hidden text-body-sm md:table-cell">{r.en_metricas ? "Cuenta" : <span className="text-muted-foreground">No cuenta</span>}</TableCell>
                  <TableCell>{r.activo ? <Badge variant="success" size="sm">Activo</Badge> : <Badge variant="secondary" size="sm">Inactivo</Badge>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      <ReclutadorDialog reclutador={editando} onClose={() => setEditando(null)} onGuardado={cargar} />
    </div>
  )
}

function ReclutadorDialog({ reclutador, onClose, onGuardado }: {
  reclutador: ReclutadorAdmin | "nuevo" | null
  onClose: () => void
  onGuardado: () => Promise<void>
}) {
  const id = useId()
  const abierto = reclutador !== null
  const nuevo = reclutador === "nuevo"
  const [datos, setDatos] = useState<DatosReclutador>(NUEVO)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  // Edición: como las fichas, cada cambio se guarda solo; sin botón Guardar.
  const autosave = useAutosave<DatosReclutador>(async valor => {
    if (nuevo || !reclutador) return false
    const { error: problema } = await guardarReclutador(reclutador.id, valor)
    setError(problema ?? null)
    if (!problema) await onGuardado()
    return !problema
  })

  useAlCambiar(reclutador, actual => {
    if (!actual) return
    setDatos(actual === "nuevo" ? NUEVO : {
      nombre: actual.nombre, nombre_corto: actual.nombre_corto, nombre_pase: actual.nombre_pase,
      en_metricas: actual.en_metricas, activo: actual.activo,
    })
    setError(null)
    autosave.reset()
  })

  const cambiar = (cambios: Partial<DatosReclutador>) => {
    const siguiente = { ...datos, ...cambios }
    setDatos(siguiente)
    if (nuevo) { setError(null); return }
    const falta = !siguiente.nombre.trim() ? "Falta el nombre" : !siguiente.nombre_corto.trim() ? "Falta el nombre corto" : null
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
    const { error: problema } = await guardarReclutador(null, datos)
    setGuardando(false)
    if (problema) { setError(problema); return }
    notify.success("Reclutador agregado")
    await onGuardado()
    onClose()
  }

  // Edición: el título es el registro, como en las fichas.
  const titulo = nuevo || !reclutador ? "Agregar reclutador" : nombrePropio(reclutador.nombre)
  const interruptor = (sufijo: string, etiqueta: string, ayuda: string, valor: boolean, cambio: (v: boolean) => void) => (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <Label htmlFor={`${id}-${sufijo}`} className="cursor-pointer">{etiqueta}</Label>
        <p id={`${id}-${sufijo}-ayuda`} className="mt-1 text-body-sm text-muted-foreground">{ayuda}</p>
      </div>
      <Switch id={`${id}-${sufijo}`} checked={valor} onCheckedChange={cambio} aria-describedby={`${id}-${sufijo}-ayuda`} />
    </div>
  )

  return (
    <ResponsiveShell open={abierto} onClose={cerrar} size="sm" title={titulo}>
      <ModalHeader title={titulo} onClose={cerrar}
        aside={nuevo ? undefined : <SaveStatus status={error ? "error" : autosave.status} error={error ?? undefined} />} />
      <ModalBody className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor={`${id}-nombre`}>Nombre completo</Label>
          <PersonNameInput id={`${id}-nombre`} value={datos.nombre} onValueChange={nombre => cambiar({ nombre })} />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${id}-corto`}>Nombre corto</Label>
          <Input id={`${id}-corto`} maxLength={40} autoComplete="off" value={datos.nombre_corto}
            onChange={event => cambiar({ nombre_corto: event.target.value })} aria-describedby={`${id}-corto-ayuda`} />
          <p id={`${id}-corto-ayuda`} className="text-body-sm text-muted-foreground">El que sale en Indicadores, filtros y mensajes.</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${id}-pase`}>Nombre en el pase de entrevista</Label>
          <Input id={`${id}-pase`} maxLength={60} autoComplete="off" value={datos.nombre_pase ?? ""}
            placeholder={datos.nombre.trim() ? nombreEnPase(null, nombrePropio(datos.nombre)) : "Lic. Nombre Apellido"}
            onChange={event => cambiar({ nombre_pase: event.target.value })} aria-describedby={`${id}-pase-ayuda`} />
          <p id={`${id}-pase-ayuda`} className="text-body-sm text-muted-foreground">Vacío: «Lic.» con su primer nombre y apellido.</p>
        </div>
        {interruptor("metricas", "Cuenta en Indicadores", "Sus contrataciones y candidatos entran a las metas y resúmenes.", datos.en_metricas, en_metricas => cambiar({ en_metricas }))}
        {interruptor("activo", "Activo", "Apagado: ya no aparece para elegirlo; lo ya registrado lo conserva.", datos.activo, activo => cambiar({ activo }))}
        {nuevo && error && <p role="alert" className="text-body-sm text-destructive">{error}</p>}
      </ModalBody>
      {nuevo && <ModalFooter onCancel={onClose} onConfirm={() => void guardar()} confirmLabel="Agregar" saving={guardando} />}
    </ResponsiveShell>
  )
}
