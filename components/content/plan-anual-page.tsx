"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Calendar, CalendarDays, CalendarPlus, FileInput, Pin, Plus, Printer, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { FilterBar, type Filter, type FilterFieldDef } from "@/components/ui/filter-token-bar"
import { Skeleton } from "@/components/ui/skeleton"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { useRole } from "@/lib/hooks"
import { notify } from "@/lib/notify"
import { useCatalogoCursos } from "@/lib/hooks/useCatalogoCursos"
import { cargarAniosPlan, cargarCursosFijos, cargarMesesIniciados, cargarPlan, completarCursosFijos, eliminarCurso, guardarCurso, guardarSeguimiento, iniciarMes, MESES, ordenarCursosMes, type CursoFijo, type CursoPlan, type CursoSeguimiento, type DatosCurso, type DatosSeguimiento } from "@/lib/plan-anual"
import { anioInicial, aniosConDatos, aniosParaCrear, rutaCursosFijos, rutaImportarDnc } from "@/lib/plan-anual-rutas"
import { LinkPendingIcon } from "@/components/ui/link-pending-icon"
import { PlanAnualCourseDialog } from "@/components/content/plan-anual-course-dialog"
import { PlanAnualCourseRecord } from "@/components/content/plan-anual-course-record"
import { PlanAnualStartDialog } from "@/components/content/plan-anual-start-dialog"
import { PlanAnualTable } from "@/components/content/plan-anual-table"
import { PlanAnualProgressDialog } from "@/components/content/plan-anual-progress-dialog"
import { PlanAnualMetricsDialog } from "@/components/content/plan-anual-metrics-dialog"
import { PlanAnualPrint } from "@/components/content/plan-anual-print"
import { describeSupabaseError } from "@/lib/supabase/errors"

/** Acción de la barra: con poco espacio solo muestra el ícono y su nombre va en el tooltip. */
function ToolbarAction({ icon: Icon, label, variant = "outline", disabled, onClick, href }: {
  icon: LucideIcon
  label: string
  variant?: "default" | "outline"
  disabled?: boolean
  onClick?: () => void
  href?: string
}) {
  const texto = <span className="hidden @3xl:inline">{label}</span>
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {href ? (
          // Si la página tarda, el ícono pasa a spinner.
          <Button asChild size="sm" variant={variant} aria-label={label}><Link href={href}><LinkPendingIcon icon={Icon} />{texto}</Link></Button>
        ) : (
          <Button type="button" size="sm" variant={variant} onClick={onClick} disabled={disabled} aria-label={label}><Icon aria-hidden="true" />{texto}</Button>
        )}
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  )
}

export default function PlanAnualPage({ initialYear, initialMonth }: {
  /** Año y mes de la URL (`?anio=&mes=`); sin ellos, el año actual y su primer mes. */
  initialYear: number | null
  initialMonth: number | null
}) {
  const { canEdit } = useRole()
  const [year, setYear] = useState(initialYear ?? new Date().getFullYear())
  const [selectedMonth, setSelectedMonth] = useState(initialMonth ?? 1)
  const [months, setMonths] = useState<number[]>([])
  const [planYears, setPlanYears] = useState<number[]>([])
  // Con año en la URL se carga de inmediato; sin él, se espera a saber qué años tienen plan.
  const [yearResolved, setYearResolved] = useState(initialYear !== null)
  const [courses, setCourses] = useState<CursoPlan[]>([])
  const [loadedYear, setLoadedYear] = useState<number | null>(null)
  // El error es de un año: al cambiar de año deja de mostrarse y vuelve el esqueleto.
  const [failure, setFailure] = useState<{ year: number; message: string } | null>(null)
  const error = failure?.year === year ? failure.message : null
  const loading = loadedYear !== year && !error
  const [startOpen, setStartOpen] = useState(false)
  const [fijos, setFijos] = useState<CursoFijo[]>([])
  const [addOpen, setAddOpen] = useState(false)
  // Ficha del curso: toma el curso de la lista para mostrar lo recién guardado.
  const [fichaId, setFichaId] = useState<string | null>(null)
  const [fichaOpen, setFichaOpen] = useState(false)
  // Borrado desde la ficha: la ficha se cierra y la fila muestra "Curso eliminado" y cae (RemovedTableRow).
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [progressCourse, setProgressCourse] = useState<CursoSeguimiento | null>(null)
  const [metricsCourse, setMetricsCourse] = useState<CursoPlan | null>(null)
  const catalogo = useCatalogoCursos()

  // Los años con plan no dependen del año visible: una sola consulta por visita.
  useEffect(() => {
    let active = true
    cargarCursosFijos().then(lista => {
      if (active) setFijos(lista)
    }).catch(() => {
      // Sin la lista, el plan se muestra en su orden capturado.
    })
    cargarAniosPlan().then(anios => {
      if (!active) return
      setPlanYears(anios)
      // Sin año en la URL: el actual si tiene plan; si no, el más reciente con plan.
      if (initialYear === null) {
        setYear(current => anioInicial(current, anios))
      }
      setYearResolved(true)
    }).catch(() => {
      // Sin la lista, el selector solo ofrece el año visible.
      if (active) setYearResolved(true)
    })
    return () => { active = false }
  }, [initialYear])

  useEffect(() => {
    if (!yearResolved) return
    let active = true
    cargarPlan(year).then(data => {
      if (!active) return
      setMonths(data.meses)
      setCourses(data.cursos)
      setSelectedMonth(current => data.meses.includes(current) ? current : data.meses[0] ?? 1)
      setLoadedYear(year)
      setFailure(null)
    }).catch(cause => {
      if (active) setFailure({ year, message: describeSupabaseError(cause, "No se pudo cargar el plan anual") })
    })
    return () => { active = false }
  }, [year, yearResolved])

  const ready = loadedYear === year
  // El filtro solo lista años con plan; el año nuevo se elige en Iniciar mes.
  const yearOptions = aniosConDatos(year, planYears)
  const monthOptions = months.length ? months : [selectedMonth]
  // Los cursos fijos van primero en cada mes, en el orden de su lista.
  const visibleCourses = ordenarCursosMes(courses.filter(course => course.mes === selectedMonth), fijos)
  const monthStarted = months.includes(selectedMonth)

  // Tras guardar se actualiza el estado con la fila devuelta, sin recargar el año completo.
  function upsertCourse(saved: CursoPlan) {
    setCourses(current => current.some(course => course.id === saved.id)
      ? current.map(course => course.id === saved.id ? saved : course)
      : [...current, saved])
  }

  function openAddCourse() {
    catalogo.cargar()
    setAddOpen(true)
  }

  function openFicha(course: CursoPlan) {
    catalogo.cargar()
    setFichaId(course.id)
    setFichaOpen(true)
  }

  function closeFicha() {
    setFichaOpen(false)
  }

  function quitarCurso(id: string) {
    setCourses(current => current.filter(item => item.id !== id))
    setRemovingId(current => current === id ? null : current)
  }

  async function handleStart(anio: number, month: number) {
    await iniciarMes(anio, month)
    setPlanYears(current => current.includes(anio) ? current : [...current, anio])
    // Cada mes nuevo trae sus cursos fijos.
    if (anio === year) {
      setMonths(current => [...current, month].sort((left, right) => left - right))
      const agregados = await completarCursosFijos(anio, [month], courses, fijos)
      if (agregados.length) setCourses(current => [...current, ...agregados])
    } else {
      // Otro año: se completa con sus cursos reales y luego el plan salta a ese año.
      const plan = await cargarPlan(anio)
      await completarCursosFijos(anio, [month], plan.cursos, fijos)
      setYear(anio)
    }
    setSelectedMonth(month)
    setStartOpen(false)
    notify.success(`${MESES[month - 1]} listo para capturar cursos`)
  }

  async function handleAdd(data: DatosCurso) {
    if (visibleCourses.some(course => course.course_id === data.course_id)) {
      throw new Error(`Ese curso ya está en ${MESES[selectedMonth - 1]}.`)
    }
    const nextOrder = Math.max(0, ...visibleCourses.map(course => course.orden)) + 1
    upsertCourse(await guardarCurso(year, selectedMonth, nextOrder, data))
    setAddOpen(false)
    notify.success("Curso guardado")
  }

  /** Autoguardado desde la ficha: sin aviso de éxito (el estado se ve en el encabezado). */
  async function saveFromFicha(course: CursoPlan, data: DatosCurso) {
    if (courses.some(item => item.mes === course.mes && item.course_id === data.course_id && item.id !== course.id)) {
      notify.error(`Ese curso ya está en ${MESES[course.mes - 1]}.`)
      return false
    }
    try {
      upsertCourse(await guardarCurso(course.anio, course.mes, course.orden, data, course))
      return true
    } catch (cause) {
      notify.error(describeSupabaseError(cause, "No se pudo guardar el curso"))
      return false
    }
  }

  /** Borrado real desde la ficha; el aviso en la fila lo pone la tabla al cerrarse la ficha. */
  async function deleteFromFicha(course: CursoPlan) {
    try {
      await eliminarCurso(course.id)
      // Se marca aquí y no al cerrar: la ficha se cierra en el mismo instante con su onClose anterior.
      setRemovingId(course.id)
      return true
    } catch (cause) {
      notify.error(describeSupabaseError(cause, "No se pudo eliminar el curso"))
      return false
    }
  }

  async function handleProgressSave(data: DatosSeguimiento) {
    if (!progressCourse) return
    upsertCourse(await guardarSeguimiento(progressCourse.id, data))
    setProgressCourse(null)
    notify.success("Seguimiento guardado")
  }

  const periodFields: FilterFieldDef[] = [
    ...(ready
      ? [{
          id: "mes",
          label: "Mes",
          icon: <CalendarDays aria-hidden="true" />,
          operators: [],
          options: monthOptions.map((month) => ({
            value: String(month),
            label: `${MESES[month - 1]}${months.length ? "" : " · Sin iniciar"}`,
          })),
        }]
      : []),
    {
      id: "anio",
      label: "Año",
      icon: <Calendar aria-hidden="true" />,
      operators: [],
      options: yearOptions.map((option) => ({ value: String(option), label: String(option) })),
    },
  ]

  const periodFilters: Filter[] = [
    ...(ready ? [{ id: "mes", field: "mes", operator: "is", values: [String(selectedMonth)], locked: true }] : []),
    { id: "anio", field: "anio", operator: "is", values: [String(year)], locked: true },
  ]

  return (
    <div className="space-y-6 dense:space-y-4">
      <div className="@container">
        <div className="flex flex-wrap items-center gap-2">
          <FilterBar
            hideAdd
            aria-label="Periodo del plan anual"
            fields={periodFields}
            value={periodFilters}
            onChange={(next) => {
              const nextYear = Number(next.find((f) => f.field === "anio")?.values[0] ?? year)
              if (nextYear !== year) {
                setYear(nextYear)
                setSelectedMonth(1)
                return
              }
              const nextMonth = Number(next.find((f) => f.field === "mes")?.values[0] ?? selectedMonth)
              if (nextMonth !== selectedMonth) setSelectedMonth(nextMonth)
            }}
          />
          {ready && (
            <TooltipProvider delayDuration={300}>
              <div className="ml-auto flex flex-wrap items-center gap-2">
                {/* Imprime el año completo; lo puede hacer quien consulta el plan. */}
                <ToolbarAction icon={Printer} label="Imprimir" disabled={courses.length === 0} onClick={() => window.print()} />
                {canEdit && <ToolbarAction icon={Pin} label="Cursos fijos" href={rutaCursosFijos(year)} />}
                {canEdit && <ToolbarAction icon={FileInput} label="Importar DNC" href={rutaImportarDnc(year)} />}
                {canEdit && monthStarted && <ToolbarAction icon={Plus} label="Agregar curso" onClick={openAddCourse} />}
                {canEdit && <ToolbarAction icon={CalendarPlus} label="Iniciar mes" variant="default" onClick={() => setStartOpen(true)} />}
              </div>
            </TooltipProvider>
          )}
        </div>
      </div>

      {error && <p role="alert" className="text-body-md text-destructive">{error}</p>}
      {loading && <Skeleton className="h-32 w-full rounded-xl" aria-label="Cargando plan anual" />}

      {ready && (
        <Card>
          <PlanAnualTable cursos={visibleCourses} onOpen={setProgressCourse} onMetrics={setMetricsCourse}
            onView={openFicha} canEdit={canEdit} removingId={removingId} onRemoved={quitarCurso} />
        </Card>
      )}

      {ready && <PlanAnualPrint anio={year} meses={months} cursos={courses} fijos={fijos} />}

      {startOpen && (
        <PlanAnualStartDialog anios={aniosParaCrear(year)} anioInicial={year} preferredMonth={selectedMonth}
          cargarIniciados={cargarMesesIniciados} onClose={() => setStartOpen(false)} onStart={handleStart} />
      )}
      {addOpen && (
        <PlanAnualCourseDialog mes={MESES[selectedMonth - 1]}
          catalog={catalogo.cursos} catalogLoading={catalogo.loading} catalogError={catalogo.error}
          onClose={() => setAddOpen(false)} onSave={handleAdd} />
      )}
      <PlanAnualCourseRecord curso={courses.find(item => item.id === fichaId) ?? null} open={fichaOpen} canEdit={canEdit}
        catalog={catalogo.cursos} catalogLoading={catalogo.loading} catalogError={catalogo.error}
        onClose={closeFicha} onSave={saveFromFicha} onDelete={deleteFromFicha} />
      {progressCourse && (
        <PlanAnualProgressDialog key={progressCourse.id} curso={progressCourse} canEdit={canEdit}
          onClose={() => setProgressCourse(null)} onSave={handleProgressSave} />
      )}
      {metricsCourse && (
        <PlanAnualMetricsDialog key={metricsCourse.id} curso={metricsCourse}
          onClose={() => setMetricsCourse(null)} />
      )}
    </div>
  )
}
