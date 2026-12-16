// ─── Tipos del dominio de promociones ──────────────────────────────────────

export type AptitudStatus = "apto" | "no_apto" | "pendiente" | "en_revision" | "pendiente_examen" | "examen_aplicado" | "bloqueado_examen"
export interface CursoRequerido {
  nombre: string
  completado: boolean
  fechaAplicacion?: string
  calificacion?: number
}

export interface ReglaPromocion {
  puesto: string
  promocionA?: string
  minTemporalidadMeses: number
  minCalificacionExamen?: number
  minCalificacionEvaluacion: number
  minPorcentajeCursos: number
  descripcion?: string
}

export interface EvaluacionDesempeño {
  fecha: string
  calificacion: number
  periodo?: string
  evaluador?: string
}

export interface EmpleadoPromocion {
  id: string
  numero?: string
  nombre: string
  puesto: string
  departamento: string
  area?: string
  turno?: string
  fechaIngresoPuesto: string
  fechaExamenGuardada?: string
  /** Último examen generado en /examenes (yyyy-mm-dd); la calificación se captura aparte. */
  fechaExamenGenerado?: string
  calificacionExamen?: number
  intentosExamen?: number
  cursosRequeridos: CursoRequerido[]
  evaluaciones: EvaluacionDesempeño[]
  regla?: ReglaPromocion
}

export interface ExamenPromocionInput {
  fechaExamen: string
  calExamen: number | null
  intentosPrevios?: number
  nuevoIntento?: boolean
}

export interface ConfirmarPromocionInput {
  fechaInicio: string
}

/** Registro final: el examen va solo si el puesto lo pide. */
export interface RegistrarPromocionInput extends ConfirmarPromocionInput {
  examen?: ExamenPromocionInput
}
