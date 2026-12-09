import type { IncidenciaCategory } from '@/lib/hooks/useIncidencias'

// ─────────────────────────────────────────────────────────────────────────────
// Metadata de categorías de incidencias (colores y etiquetas cortas)
// Fuente única de verdad — importar desde aquí en cualquier componente.
// ─────────────────────────────────────────────────────────────────────────────

/** `codigo`: la letra con que llega en el reporte diario de asistencia (Reclutamiento). */
export const CATEGORY_META: Record<IncidenciaCategory, { color: string; shortLabel: string; codigo: string }> = {
  'FALTA INJUSTIFICADA': { color: 'text-destructive', shortLabel: 'F. Injust.', codigo: 'F' },
  'DIA FESTIVO':         { color: 'text-info', shortLabel: 'Festivo', codigo: 'DF' },
  'FALTAS JUST':         { color: 'text-warning-deep', shortLabel: 'F. Just.', codigo: 'FJ' },
  'SANCIÓN':             { color: 'text-destructive', shortLabel: 'Sanción', codigo: 'S' },
  'PERMISO':             { color: 'text-primary-text', shortLabel: 'Permiso', codigo: 'P' },
  'CAMBIO TURNO':        { color: 'text-info', shortLabel: 'C. Turno', codigo: 'CT' },
  'INCAPACIDAD':         { color: 'text-warning-deep', shortLabel: 'Incap.', codigo: 'I' },
  'VACACIÓN':            { color: 'text-success', shortLabel: 'Vacación', codigo: 'V' },
  'TXT':                 { color: 'text-muted-foreground', shortLabel: 'TXT', codigo: 'TXT' },
  'DESCANSO':            { color: 'text-success', shortLabel: 'Descanso', codigo: 'D' },
  'PERMISO HORAS':       { color: 'text-primary-text', shortLabel: 'Perm. Hrs', codigo: 'PH' },
}

/** Categoría de una letra del reporte diario; null si no es una incidencia del catálogo. */
export const categoriaPorCodigo = (codigo: string) =>
  Object.values(CATEGORY_META).find(meta => meta.codigo === codigo) ?? null
