"use client"

import { useEffect, useState } from "react"
import { Building2, Calendar, FilePlus2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { FilterBar, type Filter, type FilterFieldDef } from "@/components/ui/filter-token-bar"
import { Skeleton } from "@/components/ui/skeleton"
import { DncCreateDialog } from "@/components/content/dnc-create-dialog"
import { DncNeedDialog } from "@/components/content/dnc-need-dialog"
import { DncNeedRecord } from "@/components/content/dnc-need-record"
import { DncReport } from "@/components/content/dnc-report"
import { useRole } from "@/lib/hooks"
import { useCatalogoCursos } from "@/lib/hooks/useCatalogoCursos"
import { notify } from "@/lib/notify"
import { anioInicial, aniosConDatos, aniosParaCrear } from "@/lib/plan-anual-rutas"
import {
  cargarAnioDnc, cargarCatalogosDnc, crearReporteDnc, departamentosConDnc, eliminarNecesidadDnc, guardarEncabezadoDnc, guardarNecesidadDnc,
  nombreDepartamento, ordenarReportes, programacionPrevia, sincronizarProgramacionDnc, type CambiosEncabezadoDnc, type DatosNecesidad, type DncDepartment, type DncNecesidad, type DncPosition, type DncReporte,
} from "@/lib/dnc"
import { describeSupabaseError } from "@/lib/supabase/errors"

export default function DncPage() {
  const { canEdit } = useRole()
  const [year, setYear] = useState(() => new Date().getFullYear())
  const [loadedYear, setLoadedYear] = useState<number | null>(null)
  const [catalogsReady, setCatalogsReady] = useState(false)
  const [departments, setDepartments] = useState<DncDepartment[]>([])
  const [positions, setPositions] = useState<DncPosition[]>([])
  const [reports, setReports] = useState<DncReporte[]>([])
  const [needs, setNeeds] = useState<DncNecesidad[]>([])
  const [savedYears, setSavedYears] = useState<number[]>([])
  const [selectedReportId, setSelectedReportId] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [catalogError, setCatalogError] = useState<string | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [needDialog, setNeedDialog] = useState<DncNecesidad | "new" | null>(null)
  // Ficha de la necesidad: toma la necesidad de la lista para mostrar lo recién guardado.
  const [fichaId, setFichaId] = useState<string | null>(null)
  const [fichaOpen, setFichaOpen] = useState(false)
  // Borrado desde la ficha: la fila muestra "Necesidad eliminada" y cae (RemovedTableRow).
  const [removingId, setRemovingId] = useState<string | null>(null)
  const cursos = useCatalogoCursos()

  // Departamentos, puestos y años no dependen del año visible: una sola carga por visita.
  // Abre en el año actual si tiene DNC; si no, en el más reciente con datos.
  useEffect(() => {
    let active = true
    cargarCatalogosDnc().then(data => {
      if (!active) return
      setDepartments(data.departamentos)
      setPositions(data.puestos)
      setSavedYears(data.anios)
      setYear(current => anioInicial(current, data.anios))
      setCatalogsReady(true)
    }).catch(cause => {
      if (active) setCatalogError(describeSupabaseError(cause, "No se pudo cargar el DNC"))
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!catalogsReady) return
    let active = true
    cargarAnioDnc(year).then(data => {
      if (!active) return
      setReports(data.reportes)
      setNeeds(data.necesidades)
      setSelectedReportId(current => data.reportes.some(reporte => reporte.id === current)
        ? current : data.reportes[0]?.id ?? "")
      setLoadedYear(year)
    }).catch(cause => {
      if (active) setError(describeSupabaseError(cause, "No se pudo cargar el DNC"))
    })
    return () => { active = false }
  }, [year, catalogsReady])

  const loadError = catalogError ?? error
  const ready = catalogsReady && loadedYear === year && !loadError
  // El filtro solo lista años con DNC; el año nuevo se elige al crear.
  const yearOptions = aniosConDatos(year, savedYears)
  const selectedReport = reports.find(reporte => reporte.id === selectedReportId) ?? null
  const reportNeeds = needs.filter(need => need.reporte_id === selectedReportId)
  const reportPositions = positions.filter(position => position.department_id === selectedReport?.department_id)

  // Tras cada cambio se actualiza el estado con lo que devuelve la BD, sin recargar el año completo.
  async function handleCreate(anio: number, departmentId: string) {
    const reporte = await crearReporteDnc(anio, departmentId)
    setSavedYears(current => current.includes(anio) ? current : [...current, anio])
    setSelectedReportId(reporte.id)
    if (anio === year) {
      setReports(current => ordenarReportes([...current, reporte]))
    } else {
      setError(null)
      setYear(anio)
    }
    setCreateOpen(false)
    notify.success("Reporte DNC creado")
  }

  async function handleSaveHeader(cambios: CambiosEncabezadoDnc) {
    if (!selectedReport) return
    const updatedAt = await guardarEncabezadoDnc(selectedReport.id, cambios)
    setReports(current => current.map(reporte => reporte.id === selectedReport.id
      ? { ...reporte, ...cambios, updated_at: updatedAt }
      : reporte))
    notify.success("Cambios guardados")
  }

  function openNeedDialog(need: DncNecesidad | "new") {
    cursos.cargar()
    setNeedDialog(need)
  }

  function openFicha(need: DncNecesidad) {
    cursos.cargar()
    setFichaId(need.id)
    setFichaOpen(true)
  }

  function quitarNecesidad(id: string) {
    setNeeds(current => current.filter(item => item.id !== id))
    setRemovingId(current => current === id ? null : current)
  }

  /** Guarda la necesidad y alinea mes y tipo del mismo curso en las demás DNC del año. */
  async function persistNeed(reporteId: string, datos: DatosNecesidad, actual?: DncNecesidad) {
    const saved = await guardarNecesidadDnc(reporteId, datos, actual)
    // Un curso tiene un solo mes y tipo en el año: las demás DNC con ese curso toman los guardados.
    const programacion = { mes_sugerido: saved.mes_sugerido, tipo: saved.tipo }
    const desfasadas = needs.filter(need => need.course_id && need.course_id === saved.course_id && need.id !== saved.id
      && (need.mes_sugerido !== saved.mes_sugerido || need.tipo !== saved.tipo)).map(need => need.id)
    await sincronizarProgramacionDnc(desfasadas, programacion)
    setNeeds(current => {
      const updated = current.map(need => desfasadas.includes(need.id) ? { ...need, ...programacion } : need)
      return updated.some(need => need.id === saved.id)
        ? updated.map(need => need.id === saved.id ? saved : need)
        : [...updated, saved]
    })
  }

  async function handleSaveNeed(datos: DatosNecesidad) {
    if (!selectedReport) return
    await persistNeed(selectedReport.id, datos)
    setNeedDialog(null)
    notify.success("Necesidad guardada")
  }

  /** Autoguardado desde la ficha: sin aviso de éxito (el estado se ve en el encabezado). */
  async function saveFromFicha(need: DncNecesidad, datos: DatosNecesidad) {
    try {
      await persistNeed(need.reporte_id, datos, need)
      return true
    } catch (cause) {
      notify.error(describeSupabaseError(cause, "No se pudo guardar la necesidad"))
      return false
    }
  }

  /** Borrado real desde la ficha; la fila muestra el aviso y cae (RemovedTableRow). */
  async function deleteFromFicha(need: DncNecesidad) {
    try {
      await eliminarNecesidadDnc(need.id)
      // Se marca aquí y no al cerrar: la ficha se cierra en el mismo instante con su onClose anterior.
      setRemovingId(need.id)
      return true
    } catch (cause) {
      notify.error(describeSupabaseError(cause, "No se pudo eliminar la necesidad"))
      return false
    }
  }

  const dncFields: FilterFieldDef[] = [
    {
      id: "anio",
      label: "Año",
      icon: <Calendar aria-hidden="true" />,
      operators: [],
      options: yearOptions.map((option) => ({ value: String(option), label: String(option) })),
    },
    ...(ready && reports.length > 0
      ? [{
          id: "departamento",
          label: "Departamento",
          icon: <Building2 aria-hidden="true" />,
          operators: [],
          options: reports.map((reporte) => ({ value: reporte.id, label: nombreDepartamento(reporte) })),
        }]
      : []),
  ]

  const dncFilters: Filter[] = [
    { id: "anio", field: "anio", operator: "is", values: [String(year)], locked: true },
    ...(ready && reports.length > 0 && selectedReportId
      ? [{ id: "departamento", field: "departamento", operator: "is", values: [selectedReportId], locked: true }]
      : []),
  ]

  const filtros = (
      <FilterBar
        hideAdd
        aria-label="Filtros de DNC"
        fields={dncFields}
        value={dncFilters}
        onChange={(next) => {
          const nextYear = Number(next.find((f) => f.field === "anio")?.values[0] ?? year)
          if (nextYear !== year) {
            setError(null)
            setYear(nextYear)
            return
          }
          const nextReport = next.find((f) => f.field === "departamento")?.values[0]
          if (nextReport && nextReport !== selectedReportId) setSelectedReportId(nextReport)
        }}
      />
  )
  const crearDnc = canEdit && ready && departments.length > 0 && (
    <Button type="button" variant="outline" size="sm" onClick={() => setCreateOpen(true)}>
      <FilePlus2 aria-hidden="true" />
      Crear DNC
    </Button>
  )

  return (
    <div className="space-y-4">
      {!(ready && selectedReport) && <div className="flex flex-wrap items-center gap-2">{filtros}<div className="ml-auto">{crearDnc}</div></div>}

      {loadError && <p role="alert" className="text-body-md text-destructive">{loadError}</p>}
      {!ready && !loadError && <Skeleton className="h-32 w-full rounded-xl" aria-label="Cargando DNC" />}
      {ready && selectedReport && (
        <DncReport key={selectedReport.id} reporte={selectedReport} necesidades={reportNeeds}
          puestos={reportPositions} canEdit={canEdit} filtros={filtros} acciones={crearDnc}
          onSaveHeader={handleSaveHeader} onAdd={() => openNeedDialog("new")}
          onView={openFicha} removingId={removingId} onRemoved={quitarNecesidad} />
      )}
      {ready && !selectedReport && (
        <Card className="p-(--card-padding) text-center text-body-md text-muted-foreground">
          {departments.length
            ? `Aún no hay reportes DNC en ${year}.`
            : "Agrega departamentos en Plantilla para crear un DNC."}
        </Card>
      )}

      {createOpen && (
        <DncCreateDialog anios={aniosParaCrear(year)} anioInicial={year} departamentos={departments}
          cargarOcupados={departamentosConDnc} onClose={() => setCreateOpen(false)} onCreate={handleCreate} />
      )}
      {needDialog && selectedReport && (
        <DncNeedDialog key={needDialog === "new" ? "new" : needDialog.id}
          necesidad={needDialog === "new" ? null : needDialog}
          cursos={cursos.cursos} cursosLoading={cursos.loading} cursosError={cursos.error} puestos={reportPositions}
          departmentName={nombreDepartamento(selectedReport)}
          programacionDe={courseId => programacionPrevia(needs, reports, courseId, selectedReport.id)}
          onClose={() => setNeedDialog(null)} onSave={handleSaveNeed} />
      )}
      {selectedReport && (
        <DncNeedRecord necesidad={needs.find(need => need.id === fichaId) ?? null} open={fichaOpen}
          cursos={cursos.cursos} cursosLoading={cursos.loading} cursosError={cursos.error} puestos={reportPositions}
          departmentName={nombreDepartamento(selectedReport)}
          programacionDe={courseId => programacionPrevia(needs, reports, courseId, selectedReport.id)}
          onClose={() => setFichaOpen(false)} onSave={saveFromFicha} onDelete={deleteFromFicha} />
      )}
    </div>
  )
}
