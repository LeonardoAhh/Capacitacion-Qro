import type { EmpleadoPromocion } from "./types"
import { APTITUD_LABEL } from "./table-config"
import {
  calcularAptitud,
  mesesEnPuesto,
  porcentajeCursos,
  ultimaEvaluacion,
} from "./utils"

/** Valor con el que ordena cada columna de Categorías; null va al final. */
export function getPromotionSortValue(empleado: EmpleadoPromocion, columnId: string): string | number | null {
  switch (columnId) {
    case "empleado": return empleado.nombre.toLowerCase()
    case "puesto": return empleado.puesto.toLowerCase() || null
    case "departamento": return empleado.departamento.toLowerCase() || null
    case "seccion": return empleado.area?.toLowerCase() || null
    case "temporalidad": return mesesEnPuesto(empleado.fechaIngresoPuesto)
    case "cursos": return porcentajeCursos(empleado.cursosRequeridos)
    case "desempeno": return ultimaEvaluacion(empleado.evaluaciones)?.calificacion ?? null
    case "examen": return empleado.calificacionExamen ?? null
    // En el orden de los estados: primero quien está listo para promover.
    case "estado": return ESTADOS_ORDEN.indexOf(calcularAptitud(empleado))
    default: return null
  }
}

const ESTADOS_ORDEN = Object.keys(APTITUD_LABEL)

export function getPromotionRowView(empleado: EmpleadoPromocion) {
  const regla = empleado.regla
  const meses = mesesEnPuesto(empleado.fechaIngresoPuesto)
  const porcentajeCompletado = porcentajeCursos(empleado.cursosRequeridos)
  const evaluacion = ultimaEvaluacion(empleado.evaluaciones)
  const fechaExamen = empleado.fechaExamenGuardada
    ? new Date(`${empleado.fechaExamenGuardada}T12:00:00`)
    : null
  const fechaInicio = new Date(`${empleado.fechaIngresoPuesto}T12:00:00`)
  const examenVigente = !!fechaExamen && fechaExamen > fechaInicio

  return {
    aptitud: calcularAptitud(empleado),
    regla,
    meses,
    porcentajeCompletado,
    cursosCompletados: empleado.cursosRequeridos.filter(curso => curso.completado).length,
    evaluacion,
    cumpleTemporalidad: regla ? meses >= regla.minTemporalidadMeses : null,
    cumpleCursos: regla ? porcentajeCompletado >= regla.minPorcentajeCursos : null,
    cumpleEvaluacion: regla && evaluacion
      ? evaluacion.calificacion >= regla.minCalificacionEvaluacion
      : null,
    cumpleExamen: regla?.minCalificacionExamen != null
      ? examenVigente
        && empleado.calificacionExamen != null
        && empleado.calificacionExamen >= regla.minCalificacionExamen
      : null,
  }
}
