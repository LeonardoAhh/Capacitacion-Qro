import type { AptitudStatus } from "./types"

export const PROMOTION_TABLE_COPY = {
  accessibleName: "Seguimiento de promociones",
  employee: "Empleado",
  position: "Puesto",
  department: "Departamento",
  section: "Sección",
  tenure: "Temporalidad",
  tenureHelp: "Tiempo en el puesto actual",
  courses: "Cursos",
  performance: "Desempeño",
  exam: "Examen",
  status: "Estado",
  unavailableGroup: "Categoría A o sin categoría",
  noEvaluation: "Sin evaluar",
  unavailableValue: "—",
  notApplicable: "No aplica",
  required: "Requerido",
  minimum: "mín",
  meets: "Cumple",
  doesNotMeet: "No cumple",
} as const

/** Cada estado dice qué sigue con la persona. Lo usan la tabla, el filtro y los reportes. */
export const APTITUD_LABEL: Record<AptitudStatus, string> = {
  apto: "Listo para promover",
  pendiente_examen: "Falta examen",
  examen_aplicado: "Falta calificación",
  pendiente: "Falta evaluación",
  no_apto: "No cumple",
  en_revision: "Sin regla",
  bloqueado_examen: "Penalizado",
}

export function getUnavailableCategoryLabel(position: string): string {
  return /\sA$/i.test(position.trim()) ? "Categoría A" : "Sin categoría"
}

/** Solo lo que no cumple se resalta; lo demás queda neutro para no saturar la tabla. */
export function getCriterionTone(result: boolean | null): string {
  return result === false ? "text-destructive" : "text-foreground"
}
