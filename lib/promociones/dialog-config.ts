export const PROMOTION_DIALOG_COPY = {
  title: "Registrar promoción",
  dateLabel: "Fecha del cambio de puesto",
  dateHint: "Si no aprueba el examen, solo se guarda el intento.",
  examDateFromHistory: "Del examen generado en Exámenes. Corrígela si se aplicó otro día.",
  confirmLabel: "Registrar",
  invalidDate: "Selecciona la fecha del cambio de puesto.",
  failedExam: "No aprobó el examen. Se guardó el intento y no se aplicó el cambio de puesto.",
  saveError: "No se pudo completar la promoción.",
} as const

export const EXAM_DIALOG_COPY = {
  title: "Capturar examen",
  dateLabel: "Fecha del examen",
  scoreLabel: "Calificación",
  missingDate: "Selecciona la fecha del examen.",
  invalidDate: "La fecha del examen debe ser posterior al inicio en el puesto actual.",
  invalidScore: "Captura una calificación entre 0 y 100.",
  saveError: "No se pudo guardar el examen.",
  deleteError: "No se pudo borrar el examen.",
} as const

export function todayAsLocalDate(): string {
  const date = new Date()
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 10)
}

export function formatPromotionDate(date: Date): string {
  return date.toLocaleDateString("es-MX", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}
