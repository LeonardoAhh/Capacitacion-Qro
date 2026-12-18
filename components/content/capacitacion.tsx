"use client"

import { useState, useEffect, useCallback, useMemo, useRef } from "react"
import { useLecturaNavegador } from "@/lib/hooks/useLecturaNavegador"
import { Briefcase, Building2, BookOpen, BookUp, ClipboardList, MessageSquareShare } from "lucide-react"
import { SectionNavLayout, type SectionNavItem } from "@/components/ui/section-nav-layout"
import { useCapacitacion, useNuevoIngreso, useRole } from "@/lib/hooks"
import { EMPLEADO_CREADO_EVENT } from "@/lib/hooks/useNuevoIngreso"
import { PUESTO_CURSOS_EVENT } from "@/lib/hooks/useCapacitacion"
import type { Department, Position, Course, PositionCourse, Employee, EmployeeCourse, NuevoIngreso } from "@/lib/hooks"
import type { BajaEmpleado, DatosSoloPlantilla } from "@/lib/hooks/useCapacitacion"
import { notify } from "@/lib/notify"
import { supabase } from "@/lib/supabase/client"
import { fetchAllRows } from "@/lib/supabase/fetchAll"

import { EmployeeRecordDialog } from "@/components/content/employee-record-dialog"
import { CapMatrizModal } from "@/components/content/cap-matriz-modal"
import { CreateEmployeeDialog } from "@/components/content/create-employee-dialog"
import { SIDE_PANEL_QUERY } from "@/components/ui/side-panel"
import { useMediaQuery } from "@/lib/hooks/useMediaQuery"
import { EmployeeEvaluationsModal } from "@/components/content/plantilla/employee-evaluations-modal"
import { transporteDe, type EditEmployeeForm } from "@/components/content/employee-edit-fields"
import type { SeguimientoValue } from "@/components/content/plantilla/seguimiento-ingreso-fields"
import { CapNewPositionDialog } from "@/components/content/cap-new-position-dialog"
import type { TipoDesempeno } from "@/lib/catalogos/desempeno"
import { CapNewCourseDialog } from "@/components/content/cap-new-course-dialog"
import { CapEditCourseDialog } from "@/components/content/cap-edit-course-dialog"

import { CapPositionsTab } from "@/components/content/cap-positions-tab"
import { CapDepartamentosTab } from "@/components/content/cap-departamentos-tab"
import { CapCoursesTab } from "@/components/content/cap-courses-tab"
import { CapHistorialTab } from "@/components/content/cap-historial-tab"
import { IngresoAcciones } from "@/components/content/plantilla/ingreso-acciones"
import { IngresosSharePage } from "@/components/content/IngresosSharePage"
import { CargarCursosPage } from "@/components/content/cargar-cursos-page"
import { PLANTILLA_PATH } from "@/lib/workspace-paths"
import type { TallasEmpleado } from "@/lib/hooks/useNuevoIngreso"

const TAB_STORAGE_KEY = "plantilla:tab"
type PlantillaTab = "historial" | "cursos" | "departamentos" | "puestos" | "cargar-cursos" | "compartir-pendientes"

const SECCIONES: readonly SectionNavItem<PlantillaTab>[] = [
  { id: "historial", label: "Empleados", icon: ClipboardList },
  { id: "cursos", label: "Cursos", icon: BookOpen },
  { id: "departamentos", label: "Departamentos", icon: Building2 },
  { id: "puestos", label: "Puestos", icon: Briefcase },
  { id: "cargar-cursos", label: "Cargar cursos", icon: BookUp },
  { id: "compartir-pendientes", label: "Pendientes", icon: MessageSquareShare },
]
/** Apartados que solo ve quien edita. */
const SOLO_EDICION: readonly PlantillaTab[] = ["cargar-cursos", "compartir-pendientes"]

function isPlantillaTab(value: string | null): value is PlantillaTab {
  return SECCIONES.some(seccion => seccion.id === value)
}

/** Apartado de la URL (enlaces directos); si no hay, el último que se abrió. */
function leerApartadoGuardado(): PlantillaTab | null {
  try {
    const pedido = new URLSearchParams(window.location.search).get("seccion")
    const saved = isPlantillaTab(pedido) ? pedido : sessionStorage.getItem(TAB_STORAGE_KEY)
    return isPlantillaTab(saved) ? saved : null
  } catch {
    // sessionStorage puede no estar disponible en contextos restringidos.
    return null
  }
}


/** La URL dice el apartado (`?seccion=`); Empleados es la dirección sin parámetro. */
function hrefDeApartado(tab: PlantillaTab) {
  return tab === "historial" ? PLANTILLA_PATH : `${PLANTILLA_PATH}?seccion=${tab}`
}

export default function CapacitacionContent() {
  const { canEdit, isReadOnly, employeesOnly, supervisesEvaluations } = useRole()
  // Lo que se elige en la página manda; si no se ha elegido, el apartado guardado (solo existe en el navegador).
  const [chosenTab, setChosenTab] = useState<PlantillaTab | null>(null)
  const storedTab = useLecturaNavegador(leerApartadoGuardado, null)
  const activeTab = chosenTab ?? storedTab ?? "historial"
  const {
    fetchDepartments, fetchPositions, fetchCourses,
    fetchAllPositionCourses, fetchAllEmployeeCourses,
    fetchEmployees,
    deleteEmployee, updateEmployee,

    createPosition, updatePosition, deletePosition, createCourse, updateCourse, deleteCourse,
  } = useCapacitacion()
  const { saving: ingresoSaving, fetchAll: fetchIngresos, createRecord, updateRecord } = useNuevoIngreso()

  const [departments, setDepartments] = useState<Department[]>([])
  const [positions, setPositions] = useState<Position[]>([])
  const [courses, setCourses] = useState<Course[]>([])
  const [employees, setEmployees] = useState<Employee[]>([])
  const [ingresos, setIngresos] = useState<NuevoIngreso[]>([])
  const [compromisosNumeros, setCompromisosNumeros] = useState<ReadonlySet<string>>(() => new Set())
  const [empCourses, setEmpCourses] = useState<EmployeeCourse[]>([])
  const [positionCourses, setPositionCourses] = useState<PositionCourse[]>([])
  const [loadingPositions, setLoadingPositions] = useState(false)
  const [loadingCourses, setLoadingCourses] = useState(false)
  const [loadingCourseDetails, setLoadingCourseDetails] = useState(false)
  const [loadingEmployees, setLoadingEmployees] = useState(false)
  const employeesLoaded = useRef(false)
  const employeesLoadPromise = useRef<Promise<void> | null>(null)
  const positionsLoaded = useRef(false)
  const positionsLoadPromise = useRef<Promise<void> | null>(null)
  const coursesLoaded = useRef(false)
  // Copia en estado para dibujar: la referencia solo se lee dentro de las cargas, nunca al renderizar.
  const [coursesReady, setCoursesReady] = useState(false)
  const coursesTabDataLoaded = useRef(false)
  const coursesTabDataVersion = useRef(0)
  const coursesTabLoadPromise = useRef<Promise<void> | null>(null)

  const [newPosOpen, setNewPosOpen] = useState(false)
  const [newPosSaving, setNewPosSaving] = useState(false)
  // Puesto en edición; con valor, el modal de puesto edita en lugar de crear.
  const [editPos, setEditPos] = useState<Position | null>(null)
  const [newCourseOpen, setNewCourseOpen] = useState(false)
  const [newCourseSaving, setNewCourseSaving] = useState(false)
  const [editCourseOpen, setEditCourseOpen] = useState(false)
  const [editCourseTarget, setEditCourseTarget] = useState<Course | null>(null)

  // Ficha del empleado: toma al empleado de la lista para mostrar lo recién guardado.
  const [fichaId, setFichaId] = useState<string | null>(null)
  const [fichaIds, setFichaIds] = useState<string[]>([])
  const [fichaOpen, setFichaOpen] = useState(false)
  const fichaEmployee = useMemo(() => employees.find(emp => emp.id === fichaId) ?? null, [employees, fichaId])
  const fichaListaIds = useMemo(() => {
    const vigentes = new Set(employees.map(emp => emp.id))
    return fichaIds.filter(id => vigentes.has(id))
  }, [employees, fichaIds])
  const fichaIndex = fichaId ? fichaListaIds.indexOf(fichaId) : -1
  const fichaNavigation = useMemo(() => (
    fichaIndex >= 0 && fichaListaIds.length > 1
      ? {
          index: fichaIndex + 1,
          total: fichaListaIds.length,
          onPrevious: () => { if (fichaIndex > 0) setFichaId(fichaListaIds[fichaIndex - 1]) },
          onNext: () => { if (fichaIndex < fichaListaIds.length - 1) setFichaId(fichaListaIds[fichaIndex + 1]) },
        }
      : undefined
  ), [fichaIndex, fichaListaIds])
  // Borrado desde la ficha: la ficha se cierra y su fila muestra "Empleado eliminado" y cae
  // (RemovedTableRow); al terminar, el empleado sale de la lista.
  const [removingId, setRemovingId] = useState<string | null>(null)
  const closeFicha = useCallback(() => setFichaOpen(false), [])

  // Matriz de capacitación en la ficha (requeridos e historial); otra fila la cambia sin cerrarla.
  // Al cerrar se conserva el empleado para que la ficha se encoja con su contenido.
  const [matrizId, setMatrizId] = useState<string | null>(null)
  const [matrizOpen, setMatrizOpen] = useState(false)
  const matrizEmployee = useMemo(() => employees.find(emp => emp.id === matrizId) ?? null, [employees, matrizId])
  const closeMatriz = useCallback(() => setMatrizOpen(false), [])

  // Evaluaciones de desempeño en modal (sin salir de Plantilla) navegando sobre los visibles con número.
  const [evalsId, setEvalsId] = useState<string | null>(null)
  const [evalsIds, setEvalsIds] = useState<string[]>([])
  const evalsEmployee = useMemo(() => employees.find(emp => emp.id === evalsId) ?? null, [employees, evalsId])
  const evalsListaIds = useMemo(() => {
    const vigentes = new Set(employees.filter(emp => Boolean(emp.numero)).map(emp => emp.id))
    return evalsIds.filter(id => vigentes.has(id))
  }, [employees, evalsIds])
  const evalsIndex = evalsId ? evalsListaIds.indexOf(evalsId) : -1
  const evalsNavigation = useMemo(() => (
    evalsIndex >= 0 && evalsListaIds.length > 1
      ? {
          index: evalsIndex + 1,
          total: evalsListaIds.length,
          onPrevious: () => { if (evalsIndex > 0) setEvalsId(evalsListaIds[evalsIndex - 1]) },
          onNext: () => { if (evalsIndex < evalsListaIds.length - 1) setEvalsId(evalsListaIds[evalsIndex + 1]) },
        }
      : undefined
  ), [evalsIndex, evalsListaIds])
  const [evalsOpen, setEvalsOpen] = useState(false)
  const closeEvals = useCallback(() => setEvalsOpen(false), [])
  const [nuevoEmpleadoOpen, setNuevoEmpleadoOpen] = useState(false)
  // Con una ficha de empleado junto a la tabla, la tabla deja solo sus columnas clave.
  const conFicha = useMediaQuery(SIDE_PANEL_QUERY) && (fichaOpen || matrizOpen || evalsOpen || nuevoEmpleadoOpen)

  // Una sola ficha a la vez junto a la tabla.
  const cerrarFichas = useCallback(() => {
    setFichaOpen(false)
    setMatrizOpen(false)
    setEvalsOpen(false)
    setNewPosOpen(false)
    setNewCourseOpen(false)
    setEditCourseOpen(false)
    setNuevoEmpleadoOpen(false)
  }, [])
  const handleCommitmentsChange = useCallback((numero: string, hasCommitments: boolean) => {
    setCompromisosNumeros(prev => {
      if (prev.has(numero) === hasCommitments) return prev
      const next = new Set(prev)
      if (hasCommitments) next.add(numero)
      else next.delete(numero)
      return next
    })
  }, [])
  const quitarEmpleado = useCallback((id: string) => {
    setEmployees(prev => prev.filter(emp => emp.id !== id))
    setRemovingId(current => current === id ? null : current)
  }, [])


  const loadCoursesData = useCallback(async () => {
    setLoadingCourses(true)
    try {
      setCourses(await fetchCourses())
      coursesLoaded.current = true
    }
    catch (err) { console.error("Error loading courses:", err); notify.error("No se pudieron cargar los cursos") }
    finally {
      setLoadingCourses(false)
      // También si falló: se avisa con el toast y el apartado no se queda en el esqueleto.
      setCoursesReady(true)
    }
  }, [fetchCourses])

  const loadEmployees = useCallback((refresh = false) => {
    // Al refrescar con la tabla ya cargada (p. ej. tras crear un empleado) no se muestra el
    // esqueleto: la tabla se queda y se actualiza en su lugar al llegar los datos.
    const enSegundoPlano = refresh && employeesLoaded.current
    if (refresh) employeesLoaded.current = false
    if (employeesLoaded.current) return Promise.resolve()
    if (employeesLoadPromise.current) return employeesLoadPromise.current

    if (!enSegundoPlano) setLoadingEmployees(true)
    const loadPromise = (async () => {
      try {
        // Plantilla y el seguimiento de ingreso se muestran en la misma tabla.
        const [empleados, nuevos] = await Promise.all([fetchEmployees(), fetchIngresos()])
        setEmployees(empleados)
        setIngresos(nuevos)
        employeesLoaded.current = true
      } catch (err) {
        console.error("Error loading employees:", err instanceof Error ? err.message : JSON.stringify(err))
        notify.error("No se pudieron cargar los empleados")
      } finally {
        setLoadingEmployees(false)
        employeesLoadPromise.current = null
      }
    })()
    employeesLoadPromise.current = loadPromise
    return loadPromise
  }, [fetchEmployees, fetchIngresos])

  const ingresosPorNumero = useMemo(
    () => new Map(ingresos.flatMap(ingreso => ingreso.numero ? [[ingreso.numero, ingreso] as const] : [])),
    [ingresos],
  )

  const loadPositionData = useCallback((refresh = false) => {
    if (refresh) positionsLoaded.current = false
    if (positionsLoaded.current) return Promise.resolve()
    if (positionsLoadPromise.current) return positionsLoadPromise.current

    setLoadingPositions(true)
    const loadPromise = (async () => {
      try {
        const [depts, pos] = await Promise.all([fetchDepartments(), fetchPositions()])
        setDepartments(depts); setPositions(pos)
        positionsLoaded.current = true
      } catch (err) {
        console.error("Error loading positions:", err)
        notify.error("No se pudieron cargar los puestos")
      } finally {
        setLoadingPositions(false)
        positionsLoadPromise.current = null
      }
    })()
    positionsLoadPromise.current = loadPromise
    return loadPromise
  }, [fetchDepartments, fetchPositions])

  const invalidateCoursesTabData = useCallback(() => {
    coursesTabDataLoaded.current = false
    coursesTabDataVersion.current += 1
  }, [])

  const loadCoursesTabData = useCallback(() => {
    if (coursesTabDataLoaded.current) return Promise.resolve()
    if (coursesTabLoadPromise.current) return coursesTabLoadPromise.current

    const requestVersion = coursesTabDataVersion.current
    const loadPromise = (async () => {
      if (!coursesLoaded.current) setLoadingCourses(true)
      setLoadingCourseDetails(true)
      try {
        // 1. Catálogo de cursos primero (~200 filas): la tabla se muestra al instante.
        const employeesTask = loadEmployees()
        const positionsTask = loadPositionData()
        const courseData = await fetchCourses()
        if (requestVersion !== coursesTabDataVersion.current) return

        setCourses(courseData)
        coursesLoaded.current = true
        setCoursesReady(true)
        setLoadingCourses(false)

        // 2. Relación puestos-cursos e historial en paralelo sin bloquear la lista de cursos.
        const [, , positionCourseData, employeeCourseData] = await Promise.all([
          employeesTask,
          positionsTask,
          fetchAllPositionCourses(courseData),
          fetchAllEmployeeCourses(courseData),
        ])
        if (
          requestVersion !== coursesTabDataVersion.current ||
          !employeesLoaded.current ||
          !positionsLoaded.current
        ) return
        setPositionCourses(positionCourseData)
        setEmpCourses(employeeCourseData)
        coursesTabDataLoaded.current = true
      } catch (err) {
        console.error("Error loading course tab data:", err)
        notify.error("No se pudieron cargar los cursos")
      } finally {
        setLoadingCourses(false)
        setLoadingCourseDetails(false)
        coursesTabLoadPromise.current = null
      }
    })()

    coursesTabLoadPromise.current = loadPromise
    return loadPromise
  }, [fetchAllEmployeeCourses, fetchAllPositionCourses, fetchCourses, loadEmployees, loadPositionData])

  useEffect(() => {
    loadPositionData()
    loadEmployees()
  }, [loadEmployees, loadPositionData])

  useEffect(() => {
    if (!supervisesEvaluations) return
    let active = true
    void (async () => {
      // Paginado: Supabase devuelve 1,000 filas por consulta y las evaluaciones pasan de eso.
      const data = await fetchAllRows<{ numero_empleado: string | null }>((from, to) => supabase
        .from("evaluaciones_desempeno")
        .select("numero_empleado")
        .not("compromisos", "is", null)
        .neq("compromisos", "")
        .range(from, to)).catch(() => null)
      if (!active || !data) return
      const numeros = new Set<string>()
      for (const row of data) {
        const num = row.numero_empleado as string | null
        if (num) numeros.add(num)
      }
      setCompromisosNumeros(numeros)
    })()
    return () => { active = false }
  }, [supervisesEvaluations])

  const handleTabChange = useCallback((next: PlantillaTab) => {
    setChosenTab(next)
    window.history.replaceState(null, "", hrefDeApartado(next))
    try { sessionStorage.setItem(TAB_STORAGE_KEY, next) } catch { /* ignore */ }
  }, [])

  const handleSaveNewPos = useCallback(async (name: string, departmentId: string, tipo: TipoDesempeno) => {
    setNewPosSaving(true)
    const result = await createPosition(name, departmentId, tipo)
    setNewPosSaving(false)
    if (!result.success) { notify.error(result.error ?? 'No se pudo crear el puesto'); return }
    setNewPosOpen(false)
    loadPositionData(true)
    notify.success('Puesto creado')
  }, [createPosition, loadPositionData])

  /**
   * Autoguardado de la edición de un puesto. Parte siempre del último guardado (no del que se
   * abrió): si se renombra dos veces, la segunda mueve a los empleados desde el nombre de la primera.
   */
  const editPosRef = useRef<Position | null>(null)
  const handleAutosavePos = useCallback(async (positionId: string, name: string, departmentId: string, tipo: TipoDesempeno) => {
    // Si ya se abrió otro puesto en la ficha, lo pendiente es del anterior: se toma de la lista.
    const abierto = editPosRef.current?.id === positionId
    const actual = abierto ? editPosRef.current : positions.find(position => position.id === positionId) ?? null
    if (!actual) return false
    const result = await updatePosition(actual, name, departmentId, tipo)
    if (!result.success) { notify.error(result.error ?? 'No se pudo guardar el puesto'); return false }
    const guardado = { ...actual, name: name.trim().toLocaleUpperCase('es-MX'), department_id: departmentId, tipo_desempeno: tipo }
    if (abierto) {
      editPosRef.current = guardado
      setEditPos(guardado)
    }
    loadPositionData(true)
    // Al renombrar, los empleados cambiaron de puesto: Plantilla y sus cursos se vuelven a leer.
    if (guardado.name !== actual.name) { invalidateCoursesTabData(); void loadEmployees(true) }
    return true
  }, [invalidateCoursesTabData, loadEmployees, loadPositionData, positions, updatePosition])

  const nombresDePuestos = useMemo(() => new Set(positions.map(position => position.name.toLocaleUpperCase("es-MX"))), [positions])

  /** Desde el modal de edición, tras su confirmación; `true` si se eliminó. */
  const handleDeletePos = useCallback(async (position: Position) => {
    const result = await deletePosition(position)
    if (!result.success) { notify.error(result.error ?? 'No se pudo eliminar el puesto'); return false }
    setNewPosOpen(false)
    loadPositionData(true)
    invalidateCoursesTabData()
    notify.success('Puesto eliminado')
    return true
  }, [deletePosition, invalidateCoursesTabData, loadPositionData])

  const handleSaveNewCourse = useCallback(async (name: string, tipo: string, durationHours: number | null) => {
    setNewCourseSaving(true)
    const result = await createCourse(name, tipo, durationHours)
    setNewCourseSaving(false)
    if (result.success) { invalidateCoursesTabData(); setNewCourseOpen(false); loadCoursesData(); notify.success('Curso creado') }
    else notify.error(result.error ?? 'No se pudo crear el curso')
  }, [createCourse, invalidateCoursesTabData, loadCoursesData])

  // Autoguardado de la ficha del curso: sin aviso de éxito (la ficha muestra su estado).
  const handleSaveEditCourse = useCallback(async (id: string, data: { name: string; tipo: string; duration_hours: number | null }) => {
    const result = await updateCourse(id, data)
    if (!result.success) {
      notify.error(result.error ?? 'No se pudo actualizar el curso')
      return false
    }
    invalidateCoursesTabData()
    loadCoursesData()
    return true
  }, [invalidateCoursesTabData, updateCourse, loadCoursesData])

  /** Desde la ficha de edición de curso, tras su confirmación; `true` si se eliminó. */
  const handleDeleteCourse = useCallback(async (course: Course) => {
    const result = await deleteCourse(course.id)
    if (!result.success) {
      notify.error(result.error ?? 'No se pudo eliminar el curso')
      return false
    }
    setEditCourseOpen(false)
    invalidateCoursesTabData()
    loadCoursesData()
    notify.success('Curso eliminado')
    return true
  }, [deleteCourse, invalidateCoursesTabData, loadCoursesData])

  /**
   * Autoguardado de la ficha del empleado: sin aviso de éxito (la ficha muestra su estado) y la fila
   * se actualiza en su lugar, sin recargar la tabla en cada pausa.
   */
  const autosaveEmployee = useCallback(async (emp: Employee, form: EditEmployeeForm) => {
    const changes = {
      nombre: form.nombre.trim().toLocaleUpperCase("es-MX"),
      puesto: form.puesto || null, departamento: form.departamento || null,
      area: form.area || null, turno: form.turno || null,
      fecha_ingreso: form.fecha_ingreso || null, jefe_directo: form.jefe_directo || null,
      fecha_nacimiento: form.fecha_nacimiento || null, email: form.email.trim() || null,
      reclutador_id: form.reclutador_id || null,
      genero: form.genero || null,
      ...transporteDe(form),
    }
    const result = await updateEmployee(emp.id, changes)
    if (!result.success) {
      notify.error(result.error ?? 'No se pudo actualizar')
      return false
    }
    invalidateCoursesTabData()
    setEmployees(prev => prev.map(item => item.id === emp.id ? { ...item, ...changes } : item))
    // Su seguimiento recalcula fechas al cambiar el ingreso: se refresca sin recargar la tabla.
    if (emp.numero && ingresosPorNumero.has(emp.numero)) setIngresos(await fetchIngresos())
    if (result.aviso) notify.warning('Empleado actualizado', { description: result.aviso })
    return true
  }, [invalidateCoursesTabData, updateEmployee, ingresosPorNumero, fetchIngresos])

  /** Borrado real desde la ficha; la confirmación (escribir ELIMINAR) y el aviso final los pone la ficha. */
  const deleteFromFicha = useCallback(async (emp: Employee, baja: BajaEmpleado) => {
    const result = await deleteEmployee(emp.id, baja)
    if (!result.success) {
      notify.error(result.error ?? 'No se pudo eliminar')
      return false
    }
    invalidateCoursesTabData()
    // Se marca aquí y no al cerrar: la ficha se cierra en el mismo instante con su onClose anterior.
    setRemovingId(emp.id)
    return true
  }, [deleteEmployee, invalidateCoursesTabData])

  /** Autoguardado del seguimiento desde la ficha: sin aviso de éxito y sin recargar la tabla. */
  const autosaveSeguimiento = useCallback(async (ingreso: NuevoIngreso, value: SeguimientoValue) => {
    const result = await updateRecord(ingreso.id, value)
    if (!result.success) return false
    setIngresos(prev => prev.map(item => item.id === ingreso.id ? { ...item, ...value } : item))
    return true
  }, [updateRecord])

  /** Alta única: Plantilla y seguimiento de ingreso (lib/hooks/useNuevoIngreso). */
  const handleCreateIngreso = useCallback(async (data: Omit<NuevoIngreso, "id" | "created_at" | "updated_at">, transporte: DatosSoloPlantilla, tallas: TallasEmpleado) => {
    return (await createRecord(data, transporte, tallas)).success
  }, [createRecord])

  // La tabla se recarga con cualquier alta, también la de las acciones rápidas del header.
  useEffect(() => {
    const recargar = () => { invalidateCoursesTabData(); void loadEmployees(true) }
    window.addEventListener(EMPLEADO_CREADO_EVENT, recargar)
    return () => window.removeEventListener(EMPLEADO_CREADO_EVENT, recargar)
  }, [invalidateCoursesTabData, loadEmployees])

  // Cursos asignados a un puesto desde las acciones rápidas: la matriz y los avances se vuelven a leer.
  useEffect(() => {
    window.addEventListener(PUESTO_CURSOS_EVENT, invalidateCoursesTabData)
    return () => window.removeEventListener(PUESTO_CURSOS_EVENT, invalidateCoursesTabData)
  }, [invalidateCoursesTabData])

  const secciones = canEdit ? SECCIONES : SECCIONES.filter(seccion => !SOLO_EDICION.includes(seccion.id))
  const currentTab: PlantillaTab = employeesOnly || !secciones.some(seccion => seccion.id === activeTab) ? "historial" : activeTab

  // Los datos del apartado se piden según el que está a la vista, llegue como llegue: pestaña,
  // recarga o un enlace con ?seccion= estando ya en Plantilla (p. ej. desde el asistente).
  useEffect(() => {
    if (currentTab === "cursos") void loadCoursesTabData()
    // Solo el catálogo: la plantilla ya está en memoria.
    else if (currentTab === "cargar-cursos" && !coursesLoaded.current) void loadCoursesData()
  }, [currentTab, loadCoursesData, loadCoursesTabData])

  // Cada ficha va junto al contenido de su apartado, debajo de su barra de búsqueda y acciones.
  const fichasEmpleado = (
    <>
      <EmployeeRecordDialog
        employee={fichaEmployee}
        ingreso={fichaEmployee?.numero ? ingresosPorNumero.get(fichaEmployee.numero) ?? null : null}
        open={fichaOpen}
        canEdit={canEdit && !isReadOnly}
        navigation={fichaNavigation}
        onClose={closeFicha}
        onSave={autosaveEmployee}
        onSaveSeguimiento={autosaveSeguimiento}
        onDelete={deleteFromFicha}
      />

      {matrizEmployee && (
        <CapMatrizModal
          employee={matrizEmployee}
          open={matrizOpen}
          onClose={closeMatriz}
        />
      )}

      {evalsEmployee && (
        <EmployeeEvaluationsModal
          employee={evalsEmployee}
          open={evalsOpen}
          canEdit={canEdit && !isReadOnly}
          navigation={evalsNavigation}
          onCommitmentsChange={handleCommitmentsChange}
          onClose={closeEvals}
        />
      )}
      {canEdit && (
        <CreateEmployeeDialog
          enFicha
          open={nuevoEmpleadoOpen}
          saving={ingresoSaving}
          onClose={() => setNuevoEmpleadoOpen(false)}
          onCreate={handleCreateIngreso}
        />
      )}
    </>
  )
  const fichaPuesto = (
    <>
      <CapNewPositionDialog
        open={newPosOpen}
        saving={newPosSaving}
        departments={departments}
        position={editPos}
        empleadosConPuesto={editPos ? employees.filter(employee => employee.puesto === editPos.name).length : 0}
        onClose={() => setNewPosOpen(false)}
        onSave={handleSaveNewPos}
        nombresOcupados={nombresDePuestos}
        onAutosave={editPos ? handleAutosavePos : undefined}
        onDelete={editPos ? () => handleDeletePos(editPos) : undefined}
      />
    </>
  )
  const fichasCurso = (
    <>
      <CapNewCourseDialog
        open={newCourseOpen}
        saving={newCourseSaving}
        onClose={() => setNewCourseOpen(false)}
        onSave={handleSaveNewCourse}
      />

      <CapEditCourseDialog
        course={editCourseTarget}
        open={editCourseOpen}
        onClose={() => setEditCourseOpen(false)}
        onSave={handleSaveEditCourse}
        onDelete={canEdit && editCourseTarget ? () => handleDeleteCourse(editCourseTarget) : undefined}
      />
    </>
  )

  return (
    <>
      <SectionNavLayout
        label="Apartados de plantilla"
        items={secciones}
        value={currentTab}
        onValueChange={value => { cerrarFichas(); void handleTabChange(value) }}
        showNav={!employeesOnly}
      >
        {currentTab === "compartir-pendientes" ? (
          <IngresosSharePage />
        ) : currentTab === "cargar-cursos" ? (
          <CargarCursosPage employees={employees} courses={courses}
            // Sin catálogo aún (recién abierto el apartado): carga, no una lista vacía.
            loading={loadingEmployees || loadingCourses || !coursesReady}
            onSaved={invalidateCoursesTabData} />
        ) : currentTab === "departamentos" ? (
          <CapDepartamentosTab departments={departments} positions={positions} employees={employees}
            loading={loadingPositions || loadingEmployees} />
        ) : currentTab === "puestos" ? (
          <CapPositionsTab
            departments={departments}
            positions={positions}
            loadingPositions={loadingPositions}
            isReadOnly={isReadOnly}
            onNewPosition={() => { cerrarFichas(); editPosRef.current = null; setEditPos(null); setNewPosOpen(true) }}
            onEditPosition={position => { cerrarFichas(); editPosRef.current = position; setEditPos(position); setNewPosOpen(true) }}
            ficha={fichaPuesto}
            conFicha={newPosOpen}
          />
        ) : currentTab === "cursos" ? (
          <CapCoursesTab
            courses={courses}
            loadingCourses={loadingCourses || !coursesReady}
            loadingDetails={loadingCourseDetails}
            isReadOnly={isReadOnly}
            positions={positions}
            positionCourses={positionCourses}
            employees={employees}
            empCourses={empCourses}
            onNewCourse={() => { cerrarFichas(); setNewCourseOpen(true) }}
            onEditCourse={(c) => { cerrarFichas(); setEditCourseTarget(c); setEditCourseOpen(true) }}
            ficha={fichasCurso}
            conFicha={newCourseOpen || editCourseOpen}
          />
        ) : (
          <CapHistorialTab
            employees={employees}
            ingresos={ingresosPorNumero}
            compromisosNumeros={supervisesEvaluations ? compromisosNumeros : undefined}
            loadingEmployees={loadingEmployees}
            acciones={canEdit ? <IngresoAcciones onNuevo={() => { cerrarFichas(); setNuevoEmpleadoOpen(true) }} /> : undefined}
            onViewEmployee={(emp, visibleIds) => {
              cerrarFichas()
              setFichaId(emp.id)
              setFichaIds(visibleIds ?? [emp.id])
              setFichaOpen(true)
            }}
            onViewMatriz={emp => {
              cerrarFichas()
              setMatrizId(emp.id)
              setMatrizOpen(true)
            }}
            onViewEvaluations={supervisesEvaluations ? (emp, visibleIds) => {
              cerrarFichas()
              setEvalsId(emp.id)
              setEvalsIds(visibleIds ?? [emp.id])
              setEvalsOpen(true)
            } : undefined}
            canEdit={canEdit && !isReadOnly}
            removingId={removingId}
            onRemoved={quitarEmpleado}
            conFicha={conFicha}
            ficha={fichasEmpleado}
          />
        )}
      </SectionNavLayout>
    </>
  )
}
