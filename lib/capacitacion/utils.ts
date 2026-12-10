/** Calificación mínima para aprobar un curso. */
export const APROBADO_MIN = 7

export function isPassingCourseGrade(grade: number): boolean {
  return grade >= APROBADO_MIN
}
