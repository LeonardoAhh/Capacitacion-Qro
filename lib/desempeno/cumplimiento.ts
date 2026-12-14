import { normalizarPeriodoDesempeno } from "@/lib/catalogo"
import { esElegibleParaPeriodo, esPeriodoSemestral } from "@/lib/desempeno/elegibilidad"
import { periodoVigenteParaEmpleado, type OrigenEmpleado } from "@/lib/desempeno/periodo-empleado"
import type { RecepcionFisicos } from "@/lib/desempeno/ventana-entrega"

/**
 * Cumplimiento de evaluaciones de un periodo, sin acceso a datos: lo usan la página de
 * Cumplimiento (cliente) y el asistente (servidor), así ambos cuentan igual.
 */

export type EstatusEntrega = "auto" | "manual" | "pendiente" | "no_aplica"

export interface EmpleadoCumplimiento {
  id: string
  numero: string
  nombre: string
  puesto: string | null
  departamento: string | null
  area: string | null
  turno: string | null
  fechaIngreso: string | null
  origen: OrigenEmpleado
  estatus: EstatusEntrega
  /** id de evaluaciones_desempeno si existe (auto) */
  evaluacionId: string | null
  /** id de desempeno_entregas si existe (manual o físico) */
  entregaId: string | null
  fechaEntrega: string | null
  notas: string | null
  calificacionFinal: number | null
  /** Quien firmó la evaluación guardada. */
  evaluadorNombre: string | null
  /** Motivo de no elegibilidad cuando estatus = "no_aplica". */
  motivoNoAplica: string | null
  /** Indica que el formato impreso fue recibido físicamente. */
  fisicoEntregado: boolean
}

export interface DeptCumplimiento {
  departamento: string
  empleados: EmpleadoCumplimiento[]
  total: number
  entregadas: number
  fisicos: number
  porcentajeEntregadas: number
}

export interface ResumenCumplimiento {
  total: number
  entregadas: number
  porcentaje: number
  fisicos: number
  porcentajeEntregadas: number
}

export const RESUMEN_CUMPLIMIENTO_VACIO: ResumenCumplimiento = {
  total: 0,
  entregadas: 0,
  porcentaje: 0,
  fisicos: 0,
  porcentajeEntregadas: 0,
}

export interface EmpleadoCumplimientoRow {
  id: string
  numero: string | null
  nombre: string
  puesto: string | null
  departamento: string | null
  area: string | null
  turno: string | null
  fecha_ingreso: string | null
}

export interface NuevoIngresoCumplimientoRow extends EmpleadoCumplimientoRow {
  tipo_contrato: string | null
}

export interface EvaluacionCumplimientoRow {
  id: string
  numero_empleado: string
  periodo: string
  calificacion_final: number | null
  evaluador_nombre?: string | null
}

export interface EntregaCumplimientoRow {
  id: string
  numero_empleado: string
  entregada: boolean
  fecha_entrega: string | null
  notas: string | null
  fisico_entregado: boolean
}

export const COLUMNAS_EMPLEADO_CUMPLIMIENTO = "id, numero, nombre, puesto, departamento, area, turno, fecha_ingreso"
export const COLUMNAS_NUEVO_INGRESO_CUMPLIMIENTO = `${COLUMNAS_EMPLEADO_CUMPLIMIENTO}, tipo_contrato`
export const COLUMNAS_EVALUACION_CUMPLIMIENTO = "id, numero_empleado, periodo, calificacion_final, evaluador_nombre"
export const COLUMNAS_ENTREGA_CUMPLIMIENTO = "id, numero_empleado, entregada, fecha_entrega, notas, fisico_entregado"

/** Patrón para traer las evaluaciones del año del periodo; después se filtran con `delPeriodo`. */
export const patronAnioPeriodo = (periodo: string): string | null => {
  const year = periodo.match(/\d{4}$/)?.[0]
  return year ? `%${year}` : null
}

/** Incluye periodos heredados con espacios distintos. */
export function evaluacionesDelPeriodo<T extends { periodo: string | null }>(rows: T[], periodo: string): T[] {
  const target = normalizarPeriodoDesempeno(periodo)
  return rows.filter(row => row.periodo && normalizarPeriodoDesempeno(row.periodo) === target)
}

const entregada = (e: EmpleadoCumplimiento) => e.estatus === "auto" || e.estatus === "manual"
const porcentaje = (parte: number, total: number) => (total === 0 ? 0 : Math.round((parte / total) * 100))

/** Orden por número de empleado; si no es numérico, comparación natural. */
const compararPorNumero = (a: EmpleadoCumplimiento, b: EmpleadoCumplimiento) => {
  const na = parseInt(a.numero, 10)
  const nb = parseInt(b.numero, 10)
  if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb
  return a.numero.localeCompare(b.numero, "es", { numeric: true })
}

export function calcularCumplimiento({ periodo, recepcion, empleados, nuevosIngresos, evaluaciones, entregas }: {
  periodo: string
  recepcion: RecepcionFisicos
  empleados: EmpleadoCumplimientoRow[]
  nuevosIngresos: NuevoIngresoCumplimientoRow[]
  /** Ya filtradas al periodo (ver `evaluacionesDelPeriodo`). */
  evaluaciones: EvaluacionCumplimientoRow[]
  entregas: EntregaCumplimientoRow[]
}): { grupos: DeptCumplimiento[]; resumen: ResumenCumplimiento; personas: EmpleadoCumplimiento[] } {
  const evalMap = new Map<string, EvaluacionCumplimientoRow>()
  for (const e of evaluaciones) {
    if (!evalMap.has(e.numero_empleado)) evalMap.set(e.numero_empleado, e)
  }
  const entregaMap = new Map(entregas.map(e => [e.numero_empleado, e]))

  // Un contrato de prueba activo prevalece sobre la copia del mismo número
  // en employees, igual que en la búsqueda de Evaluar.
  const registros = new Map<string, { registro: EmpleadoCumplimientoRow; origen: OrigenEmpleado }>()
  for (const emp of empleados) {
    if (emp.numero) registros.set(emp.numero, { registro: emp, origen: "planta" })
  }
  for (const nuevo of nuevosIngresos) {
    if (!nuevo.numero) continue
    if (nuevo.tipo_contrato !== "Indeterminado") {
      registros.set(nuevo.numero, { registro: nuevo, origen: "nuevo_ingreso" })
    } else if (!registros.has(nuevo.numero)) {
      registros.set(nuevo.numero, { registro: nuevo, origen: "planta" })
    }
  }

  const esSemestral = esPeriodoSemestral(periodo)
  const personas: EmpleadoCumplimiento[] = []
  for (const { registro: emp, origen } of registros.values()) {
    const numero = emp.numero!
    const asignacion = periodoVigenteParaEmpleado(origen, emp.fecha_ingreso, recepcion)
    // El semestre muestra también a los no elegibles como «No aplica».
    // El mensual sólo incluye a quienes Evaluar asignaría a ese modo.
    if (esSemestral ? origen !== "planta" : asignacion.modo !== "mensuales") continue
    const evalRow = evalMap.get(numero)
    const entregaRow = entregaMap.get(numero)

    // La evaluación guardada siempre prevalece sobre la elegibilidad actual.
    const elegibilidad = esElegibleParaPeriodo(emp.fecha_ingreso, periodo)

    let estatus: EstatusEntrega
    let motivoNoAplica: string | null = null
    if (evalRow) {
      estatus = "auto"
    } else if (elegibilidad.reglaAplica && !elegibilidad.elegible) {
      estatus = "no_aplica"
      motivoNoAplica = elegibilidad.motivo
    } else if (entregaRow?.entregada) {
      estatus = "manual"
    } else {
      estatus = "pendiente"
    }

    personas.push({
      id: emp.id,
      numero,
      nombre: emp.nombre,
      puesto: emp.puesto,
      departamento: emp.departamento,
      area: emp.area,
      turno: emp.turno,
      fechaIngreso: emp.fecha_ingreso,
      origen,
      estatus,
      evaluacionId: evalRow?.id ?? null,
      entregaId: entregaRow?.id ?? null,
      fechaEntrega: entregaRow?.fecha_entrega ?? null,
      notas: entregaRow?.notas ?? null,
      calificacionFinal: evalRow?.calificacion_final ?? null,
      evaluadorNombre: evalRow?.evaluador_nombre?.trim() || null,
      motivoNoAplica,
      fisicoEntregado: entregaRow?.fisico_entregado ?? false,
    })
  }

  const porDepto = new Map<string, EmpleadoCumplimiento[]>()
  for (const emp of personas) {
    const key = emp.departamento ?? "Sin departamento"
    porDepto.set(key, [...(porDepto.get(key) ?? []), emp])
  }

  // Quien no aplica se muestra, pero no cuenta en los indicadores.
  const grupos: DeptCumplimiento[] = Array.from(porDepto.entries())
    .map(([departamento, items]) => {
      const elegibles = items.filter(i => i.estatus !== "no_aplica")
      const entregadas = elegibles.filter(entregada).length
      return {
        departamento,
        empleados: items.sort(compararPorNumero),
        total: elegibles.length,
        entregadas,
        fisicos: elegibles.filter(i => i.fisicoEntregado).length,
        porcentajeEntregadas: porcentaje(entregadas, elegibles.length),
      }
    })
    .sort((a, b) => a.departamento.localeCompare(b.departamento, "es"))

  const elegibles = personas.filter(e => e.estatus !== "no_aplica")
  const entregadas = elegibles.filter(entregada).length
  const fisicos = elegibles.filter(e => e.fisicoEntregado).length
  const resumen: ResumenCumplimiento = {
    total: elegibles.length,
    entregadas,
    porcentaje: porcentaje(fisicos, elegibles.length),
    fisicos,
    porcentajeEntregadas: porcentaje(entregadas, elegibles.length),
  }

  return { grupos, resumen, personas }
}
