"use client"

import { useCallback, useEffect, useId, useMemo, useState } from "react"
import { Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Combobox } from "@/components/ui/combobox"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { FloatingDetailPanel, type FloatingDetailNavigation } from "@/components/ui/floating-detail-panel"
import { HeaderSearch } from "@/components/ui/header-search"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TablePagination } from "@/components/ui/table-pagination"
import { TabsToolbar } from "@/components/ui/tabs-toolbar"
import { useFilasQueCaben } from "@/lib/hooks/useFilasQueCaben"
import { useAlCambiar } from "@/lib/hooks/useAlCambiar"
import { notify } from "@/lib/notify"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import {
  actualizarPlantilla, agregarPlantilla, cargarPlantillaAutorizada, quitarPlantilla,
  type CatalogoAdmin, type PlantillaAdmin, type PuestoBase, type Resultado,
} from "@/lib/catalogos/administrar"
import { llave } from "@/lib/catalogos/plantilla-autorizada"
import { coberturaDe } from "@/lib/reclutamiento/vacantes"
import { BotonNuevo } from "./catalogo-partes"
import { SkeletonList } from "@/components/ui/skeleton"
import { recordado, recordar, useRecordado } from "@/lib/reclutamiento/memoria"

type Cantidades = { autorizados: number; respaldo: number }

const PAGE_SIZE = 10

/** Entero de 0 en adelante; cualquier otra cosa es null. */
const cantidad = (texto: string) => /^\d+$/.test(texto.trim()) ? Number(texto.trim()) : null

/**
 * Diferencia contra autorizados + respaldo, con la regla de Vacantes: los ocupados cubren primero
 * la plantilla y lo que sobra, el respaldo. Solo hay "de más" al pasar de los dos juntos.
 */
function diferencia(fila: PlantillaAdmin): { texto: string; tono: string } | null {
  const { faltanPlantilla, faltanRespaldo } = coberturaDe(fila)
  if (faltanPlantilla > 0) return { texto: `Faltan ${faltanPlantilla}`, tono: "text-destructive" }
  if (faltanRespaldo > 0) return { texto: `${faltanRespaldo === 1 ? "Falta" : "Faltan"} ${faltanRespaldo} de respaldo`, tono: "text-warning-deep" }
  const sobran = fila.ocupados - fila.autorizados - fila.respaldo
  if (sobran > 0) return { texto: `${sobran} de más`, tono: "text-muted-foreground" }
  return null
}

function avisar(r: Resultado): boolean {
  if (!r.success) notify.error(r.error)
  return r.success
}

/**
 * Plantilla autorizada (solo dev): cuántas personas corresponden a cada puesto en cada área y
 * cuántas de respaldo, contra los empleados que hoy lo ocupan. Las cantidades se guardan al salir
 * del campo. Áreas se crean en Departamentos y puestos en Plantilla › Puestos.
 */
export function PlantillaAutorizadaTab({ catalogo }: { catalogo: CatalogoAdmin | null }) {
  const [datos, setDatos] = useState<{ filas: PlantillaAdmin[]; puestos: PuestoBase[] } | null>(() => recordado("plantilla-autorizada"))
  const [error, setError] = useState<string | null>(null)
  const [busqueda, setBusqueda] = useRecordado("plantilla-autorizada.busqueda", "")
  const [agregando, setAgregando] = useState(false)
  const [seleccionadoId, setSeleccionadoId] = useState<string | null>(null)
  const [page, setPage] = useRecordado("plantilla-autorizada.page", 1)

  const cargar = useCallback(async () => {
    try {
      setDatos(recordar("plantilla-autorizada", await cargarPlantillaAutorizada()))
      setError(null)
    } catch (err) {
      setError(describeSupabaseError(err, "No se pudo cargar la plantilla autorizada"))
    }
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- cargar solo cambia el estado después de un await; el análisis no lo distingue.
  useEffect(() => { void cargar() }, [cargar])

  const filas = datos?.filas ?? []
  const q = busqueda.trim().toLowerCase()
  const filtradas = q ? filas.filter(f => [f.departamento, f.area.name, f.puesto].some(t => t.toLowerCase().includes(q))) : filas
  const [tablaRef, pageSize] = useFilasQueCaben(PAGE_SIZE)
  const totalPages = Math.max(1, Math.ceil(filtradas.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const visibles = filtradas.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const indiceSeleccionado = filtradas.findIndex(f => f.id === seleccionadoId)
  const seleccionado = indiceSeleccionado >= 0 ? filtradas[indiceSeleccionado] : null

  async function guardar(fila: PlantillaAdmin, cambios: Cantidades) {
    if (cambios.autorizados === fila.autorizados && cambios.respaldo === fila.respaldo) return true
    const ok = avisar(await actualizarPlantilla(fila.id, cambios))
    if (ok) setDatos(actual => actual && { ...actual, filas: actual.filas.map(f => f.id === fila.id ? { ...f, ...cambios } : f) })
    return ok
  }

  async function quitar(fila: PlantillaAdmin) {
    const ok = await notify.confirm({
      title: `Quitar ${nombrePropio(fila.puesto)}`,
      description: `Sale de la plantilla de ${nombrePropio(fila.area.name)}. El puesto sigue en el catálogo.`,
      confirmLabel: "Quitar",
      size: "xs",
      tone: "destructive",
    })
    if (ok && avisar(await quitarPlantilla(fila.id))) {
      if (seleccionadoId === fila.id) setSeleccionadoId(null)
      await cargar()
    }
  }

  if (error) return <ErrorState fullScreen={false} title="No se pudo cargar la plantilla autorizada" description={error} primaryAction={{ label: "Reintentar", onClick: () => void cargar() }} />

  return (
    <div className="space-y-4">
      <TabsToolbar>
        <HeaderSearch label="Buscar en la plantilla" placeholder="Buscar departamento, área o puesto…" value={busqueda} onValueChange={valor => { setBusqueda(valor); setPage(1) }} />
        <BotonNuevo label="Agregar puesto" onClick={() => setAgregando(true)} />
      </TabsToolbar>

      {!datos ? <SkeletonList label="Cargando plantilla autorizada" /> : <>

        {filtradas.length === 0 ? (
          <EmptyState>{filas.length === 0 ? "Aún no hay puestos en la plantilla autorizada." : "No se encontraron puestos con esa búsqueda."}</EmptyState>
        ) : (
          <Card ref={tablaRef} className="overflow-hidden">
            <Table className="table-fixed">
              <caption className="sr-only">Plantilla autorizada por área y puesto</caption>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Puesto</TableHead>
                  <TableHead scope="col" className="hidden w-56 lg:table-cell">Área</TableHead>
                  <TableHead scope="col" className="w-28 text-right">Autorizados</TableHead>
                  <TableHead scope="col" className="w-28 text-right">Respaldo</TableHead>
                  <TableHead scope="col" className="hidden w-28 text-right sm:table-cell">Ocupados</TableHead>
                  <TableHead scope="col" className="hidden w-44 text-right md:table-cell">Diferencia</TableHead>
                  <TableHead scope="col" className="w-14 px-1"><span className="sr-only">Acciones</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibles.map(fila => (
                  <FilaPlantilla
                    key={fila.id}
                    fila={fila}
                    selected={fila.id === seleccionado?.id}
                    onVerPersonas={() => setSeleccionadoId(fila.id)}
                    onGuardar={guardar}
                    onQuitar={() => void quitar(fila)}
                  />
                ))}
              </TableBody>
            </Table>
            <TablePagination page={currentPage} pageSize={pageSize} total={filtradas.length} onPageChange={setPage} label="Paginación de la plantilla autorizada" />
          </Card>
        )}
      </>}

      <AgregarPuestoDialog open={agregando} catalogo={catalogo} puestos={datos?.puestos ?? []} filas={filas}
        onClose={() => setAgregando(false)} onAgregado={cargar} />

      {seleccionado && (
        <DetallePuestoPanel
          fila={seleccionado}
          navigation={{
            index: indiceSeleccionado + 1,
            total: filtradas.length,
            onPrevious: () => setSeleccionadoId(filtradas[indiceSeleccionado - 1].id),
            onNext: () => setSeleccionadoId(filtradas[indiceSeleccionado + 1].id),
          }}
          onClose={() => setSeleccionadoId(null)}
        />
      )}
    </div>
  )
}

function DetallePuestoPanel({ fila, navigation, onClose }: {
  fila: PlantillaAdmin
  navigation: FloatingDetailNavigation
  onClose: () => void
}) {
  const tituloPersonasId = useId()
  const puesto = nombrePropio(fila.puesto)
  const ubicacion = `${nombrePropio(fila.departamento)} › ${nombrePropio(fila.area.name)}`
  const dif = diferencia(fila)

  return (
    <FloatingDetailPanel
      title={puesto}
      description={`Personas en el puesto ${puesto} de ${ubicacion}`}
      onClose={onClose}
      navigation={navigation}
      header={
        <div className="grid gap-1">
          <p className="truncate text-body-sm text-muted-foreground">{ubicacion}</p>
          <h2 className="break-words text-heading-md text-foreground">{puesto}</h2>
        </div>
      }
    >
      <div className="space-y-6 px-(--card-padding) pb-(--card-padding)">
        <dl className="grid grid-cols-3 gap-3 border-y border-border py-4 sm:gap-4">
          <div className="grid min-w-0 content-start gap-1">
            <dt className="text-eyebrow uppercase text-muted-foreground">Autorizados</dt>
            <dd className="text-label-sm tabular-nums text-foreground">{fila.autorizados}</dd>
          </div>
          <div className="grid min-w-0 content-start gap-1">
            <dt className="text-eyebrow uppercase text-muted-foreground">Respaldo</dt>
            <dd className="text-label-sm tabular-nums text-foreground">{fila.respaldo}</dd>
          </div>
          <div className="grid min-w-0 content-start gap-1">
            <dt className="text-eyebrow uppercase text-muted-foreground">Ocupados</dt>
            <dd className="grid gap-0.5 text-label-sm tabular-nums text-foreground">
              <span>{fila.ocupados}</span>
              {dif && <span className={`text-body-sm font-normal ${dif.tono}`}>{dif.texto}</span>}
            </dd>
          </div>
        </dl>

        <section className="space-y-3" aria-labelledby={tituloPersonasId}>
          <div className="flex items-baseline justify-between gap-3">
            <h3 id={tituloPersonasId} className="text-eyebrow uppercase text-muted-foreground">Personas en este puesto</h3>
            <span className="shrink-0 text-body-sm tabular-nums text-muted-foreground">
              {fila.personas.length === 1 ? "1 persona" : `${fila.personas.length} personas`}
            </span>
          </div>

          {fila.personas.length === 0 ? (
            <EmptyState>Nadie ocupa este puesto en esta área.</EmptyState>
          ) : (
            <ul aria-label="Personas en este puesto" className="divide-y divide-border rounded-md border border-border">
              {fila.personas.map(persona => {
                const detalle = [
                  persona.numero ? `#${persona.numero}` : null,
                  persona.puesto && llave(persona.puesto) !== llave(fila.puesto) ? nombrePropio(persona.puesto) : null,
                  persona.turno ? nombrePropio(persona.turno) : null,
                ].filter(Boolean).join(" · ")
                return (
                  <li key={persona.id} className="flex min-h-(--control-height) items-center px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-label-sm text-foreground">{nombrePropio(persona.nombre)}</p>
                      {detalle && <p className="truncate text-body-sm tabular-nums text-muted-foreground">{detalle}</p>}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </FloatingDetailPanel>
  )
}

function FilaPlantilla({ fila, selected, onVerPersonas, onGuardar, onQuitar }: {
  fila: PlantillaAdmin
  selected: boolean
  onVerPersonas: () => void
  onGuardar: (fila: PlantillaAdmin, cambios: Cantidades) => Promise<boolean>
  onQuitar: () => void
}) {
  const [autorizados, setAutorizados] = useState(String(fila.autorizados))
  const [respaldo, setRespaldo] = useState(String(fila.respaldo))
  useAlCambiar(fila.autorizados, valor => setAutorizados(String(valor)))
  useAlCambiar(fila.respaldo, valor => setRespaldo(String(valor)))
  const puesto = nombrePropio(fila.puesto)
  const ubicacion = `${nombrePropio(fila.departamento)} › ${nombrePropio(fila.area.name)}`
  const dif = diferencia(fila)

  const guardar = async () => {
    const a = cantidad(autorizados)
    const r = cantidad(respaldo)
    if (a === null || r === null) {
      notify.error("Cantidad no válida", { description: "Escribe un número entero de 0 en adelante" })
      setAutorizados(String(fila.autorizados))
      setRespaldo(String(fila.respaldo))
      return
    }
    if (!(await onGuardar(fila, { autorizados: a, respaldo: r }))) {
      setAutorizados(String(fila.autorizados))
      setRespaldo(String(fila.respaldo))
    }
  }

  const campo = (valor: string, cambiar: (v: string) => void, nombre: string) => (
    <Input type="number" min={0} step={1} inputMode="numeric" aria-label={`${nombre} de ${puesto} en ${ubicacion}`}
      className="ml-auto w-20 text-right tabular-nums md:h-(--control-height-sm)" value={valor}
      onChange={event => cambiar(event.target.value)} onBlur={() => void guardar()}
      onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur() }} />
  )

  return (
    <TableRow data-state={selected ? "selected" : undefined}>
      <TableCell>
        <button
          type="button"
          aria-current={selected || undefined}
          onClick={onVerPersonas}
          className="group flex min-h-(--control-height) w-full min-w-0 flex-col justify-center rounded-md text-left md:min-h-(--control-height-sm)"
        >
          <span className="block truncate text-label-sm text-foreground underline-offset-4 group-hover:underline">{puesto}</span>
          <span className="block truncate text-body-sm text-muted-foreground lg:hidden">{ubicacion}</span>
        </button>
      </TableCell>
      <TableCell className="hidden truncate text-body-sm text-muted-foreground lg:table-cell">{ubicacion}</TableCell>
      <TableCell className="py-0 text-right">{campo(autorizados, setAutorizados, "Autorizados")}</TableCell>
      <TableCell className="py-0 text-right">{campo(respaldo, setRespaldo, "Respaldo")}</TableCell>
      <TableCell className="hidden text-right text-foreground sm:table-cell">{fila.ocupados}</TableCell>
      <TableCell className={`hidden whitespace-nowrap text-right md:table-cell ${dif?.tono ?? "text-muted-foreground"}`}>
        {dif?.texto ?? "-"}
      </TableCell>
      <TableCell className="px-1 py-0 text-center">
        <Button type="button" variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive"
          onClick={onQuitar} aria-label={`Quitar ${puesto} de ${ubicacion}`}>
          <Trash2 aria-hidden="true" />
        </Button>
      </TableCell>
    </TableRow>
  )
}

function AgregarPuestoDialog({ open, catalogo, puestos, filas, onClose, onAgregado }: {
  open: boolean
  catalogo: CatalogoAdmin | null
  puestos: PuestoBase[]
  filas: PlantillaAdmin[]
  onClose: () => void
  onAgregado: () => Promise<void>
}) {
  const id = useId()
  const [areaId, setAreaId] = useState<string | null>(null)
  const [puestoId, setPuestoId] = useState<string | null>(null)
  const [autorizados, setAutorizados] = useState("0")
  const [respaldo, setRespaldo] = useState("0")
  const [guardando, setGuardando] = useState(false)

  useAlCambiar(open, abierto => {
    if (!abierto) return
    setAreaId(null)
    setPuestoId(null)
    setAutorizados("0")
    setRespaldo("0")
  })

  const areas = useMemo(() => (catalogo?.departamentos ?? []).flatMap(d => d.areas.map(a => ({
    value: a.id, departmentId: d.id, label: `${nombrePropio(d.name)} › ${nombrePropio(a.name)}`,
  }))), [catalogo])
  const area = areas.find(a => a.value === areaId)
  const yaEstan = new Set(filas.filter(f => f.area.id === areaId).map(f => f.puesto.toLocaleUpperCase("es-MX")))
  const opcionesPuesto = area
    ? puestos.filter(p => p.department_id === area.departmentId && !yaEstan.has(p.name.toLocaleUpperCase("es-MX"))).map(p => ({ value: p.name, label: nombrePropio(p.name) }))
    : []

  const guardar = async () => {
    const a = cantidad(autorizados)
    const r = cantidad(respaldo)
    if (!areaId || !puestoId) { notify.error("Elige el área y el puesto"); return }
    if (a === null || r === null) { notify.error("Cantidad no válida", { description: "Escribe un número entero de 0 en adelante" }); return }
    setGuardando(true)
    const ok = avisar(await agregarPlantilla(areaId, puestoId, { autorizados: a, respaldo: r }))
    setGuardando(false)
    if (!ok) return
    notify.success("Puesto agregado a la plantilla")
    await onAgregado()
    onClose()
  }

  return (
    <ResponsiveShell open={open} onClose={onClose} size="sm" title="Agregar puesto" description="Agrega un puesto a la plantilla autorizada de un área">
      <ModalHeader title="Agregar puesto" subtitle="Agrega un puesto a la plantilla autorizada de un área" onClose={onClose} />
      <ModalBody className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor={`${id}-area`}>Área</Label>
          <Combobox id={`${id}-area`} modal options={areas} value={areaId} placeholder="Elige un área" searchLabel="Buscar área"
            loading={!catalogo} onSelect={valor => { setAreaId(valor); setPuestoId(null) }} />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${id}-puesto`}>Puesto</Label>
          <Combobox id={`${id}-puesto`} modal options={opcionesPuesto} value={puestoId} disabled={!area}
            placeholder={area ? "Elige un puesto" : "Primero elige el área"} searchLabel="Buscar puesto"
            emptyLabel="Sin puestos libres en este departamento." onSelect={setPuestoId} />
          {area && (
            <p className="text-body-sm text-muted-foreground">
              Sin nivel: cuenta A, B, C… juntos. Solo puestos del mismo departamento; si falta uno, créalo en Plantilla › Puestos.
            </p>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label htmlFor={`${id}-autorizados`}>Autorizados</Label>
            <Input id={`${id}-autorizados`} type="number" min={0} step={1} inputMode="numeric" value={autorizados} onChange={e => setAutorizados(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${id}-respaldo`}>Respaldo</Label>
            <Input id={`${id}-respaldo`} type="number" min={0} step={1} inputMode="numeric" value={respaldo} onChange={e => setRespaldo(e.target.value)} />
          </div>
        </div>
      </ModalBody>
      <ModalFooter onCancel={onClose} onConfirm={() => void guardar()} saving={guardando} confirmLabel="Agregar puesto" />
    </ResponsiveShell>
  )
}
