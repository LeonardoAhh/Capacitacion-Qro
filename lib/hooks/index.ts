export { useProfile } from './useProfile'
export { useSkills } from './useSkills'
export { useUser } from './useUser'
export { useRole } from './useRole'
export type { AppRole } from './useRole'
export { useCapacitacion } from './useCapacitacion'
export { useCatalogoOrganizacional } from './useCatalogoOrganizacional'
export { useExamenes } from './useExamenes'
export type { PreguntaExamen, PreguntaInsert, PreguntaUpdate } from './useExamenes'
export { useGeneradorExamen, transicionesDesde, extraerCategoria, TRANSICION_ORDEN, TRANSICION_LABEL } from './useGeneradorExamen'
export { useReglasCRUD } from './useGeneradorExamen'
export type { EmpleadoBusqueda, Categoria, TransicionExamen, ExamenGenerado, ReglaExamen, TransicionKey } from './useGeneradorExamen'
export { useNuevoIngreso } from './useNuevoIngreso'
export type { NuevoIngreso, NuevoIngresoUpdate, TipoContrato, EstadoRG, EvalStatus } from './useNuevoIngreso'
export { formatDate, daysFromToday, evalStatus, addDays, requiereAtencion } from './useNuevoIngreso'
export type {
  Department,
  Position,
  Course,
  PositionCourse,
  Employee,
  EmployeeCourse,
  CourseAlias,
  HistorialRawRecord,
  MatchStatus,
  CourseMatch,
  HistorialPreview,
  CourseProgress,
  EmployeeProgress,
} from './useCapacitacion'
export { useIncidencias, INCIDENCIA_CATEGORIES, parseIncidenciasJSON, formatMes } from './useIncidencias'
export type { IncidenciaRecord, IncidenciaInsert, IncidenciaCategory, IncidenciaMensual } from './useIncidencias'
export { usePromociones } from './usePromociones'
export { usePromocionesImport } from './usePromocionesImport'
export { useCumplimientoDesempeno } from './useCumplimientoDesempeno'
export type {
  EstatusEntrega,
  EmpleadoCumplimiento,
  DeptCumplimiento,
  ResumenCumplimiento,
} from './useCumplimientoDesempeno'
export type {
  AptitudStatus,
  CursoRequerido,
  ReglaPromocion,
  EvaluacionDesempeño,
  EmpleadoPromocion,
  ReglaPromocionJSON,
  DatosPromocionJSON,
} from '@/lib/promociones/types'

export { useCumpleanos } from './useCumpleanos'
export type { CumpleanosEntry, CumpleanosData } from './useCumpleanos'
