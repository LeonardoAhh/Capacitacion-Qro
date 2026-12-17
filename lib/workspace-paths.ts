export const TRAINING_WORKSPACE_PATH = "/kanban"
export const SAFETY_HOME_PATH = "/ehs"
/** Espacio de Seguridad e Higiene: se registra en SAFETY_ROUTES (lib/constants/roles). */
export const OCCUPATIONAL_HEALTH_PATH = "/salud-ocupacional"
/** Indicadores de Seguridad e Higiene: cuelga de /ehs, así pertenece a ese espacio. */
export const SAFETY_INDICATORS_PATH = "/ehs/indicadores"
/** Captura de fotos en el recorrido (celular); se registra en SAFETY_ROUTES (lib/constants/roles). */
export const SAFETY_WALK_CAPTURE_PATH = "/recorrido"
/** Safe Walk abierto en Fotos del recorrido (la bandeja que se clasifica en la PC). */
export const SAFETY_INBOX_PATH = `${SAFETY_HOME_PATH}?seccion=fotos`
/** Reportes semanales en PDF de Seguridad e Higiene. */
export const SAFETY_REPORTS_PATH = "/ehs/reportes"
/** Administración de lockers, tallas y stock de uniformes (Seguridad e Higiene). */
export const SAFETY_LOCKERS_PATH = "/ehs/lockers"
/** Espacio de Reclutamiento: se registra en RECRUITMENT_ROUTES (lib/constants/roles). */
export const RECRUITMENT_HOME_PATH = "/reclutamiento"
/** Reporte diario de asistencia (Reclutamiento) y su comparativa mensual. */
export const RECRUITMENT_REPORT_PATH = `${RECRUITMENT_HOME_PATH}/reporte`
export const RECRUITMENT_REPORT_COMPARISON_PATH = `${RECRUITMENT_REPORT_PATH}/comparativa`
/** Rutas de transporte: inicio del espacio de Reclutamiento. */
export const RECRUITMENT_TRANSPORT_PATH = `${RECRUITMENT_HOME_PATH}/rutas`
/** Solicitudes de vacaciones y permisos (Reclutamiento). */
export const RECRUITMENT_LEAVE_PATH = `${RECRUITMENT_HOME_PATH}/ausencias`
/** Indicadores del reclutador (Reclutamiento). */
export const RECRUITMENT_METRICS_PATH = `${RECRUITMENT_HOME_PATH}/indicadores`
/** Tablero Kanban de Reclutamiento: vacantes asignadas, responsabilidades y actividades. */
export const RECRUITMENT_ACTIVITIES_PATH = `${RECRUITMENT_HOME_PATH}/actividades`
/** Motivos de baja: gráfica, distribución por tipo y motivo de cada baja (Reclutamiento). */
export const RECRUITMENT_DEPARTURE_REASONS_PATH = `${RECRUITMENT_HOME_PATH}/motivos-baja`
/** Tabulador de sueldos (Reclutamiento). */
export const RECRUITMENT_PAY_SCALE_PATH = `${RECRUITMENT_HOME_PATH}/tabulador`
/** Candidatos en proceso y su contratación (Reclutamiento). */
export const RECRUITMENT_CANDIDATES_PATH = `${RECRUITMENT_HOME_PATH}/candidatos`
/** Perfil y onboarding ILUO 30-60-90 del equipo de Reclutamiento. */
export const RECRUITMENT_PROFILE_PATH = `${RECRUITMENT_HOME_PATH}/perfil`
/** Vacantes contra la plantilla autorizada (Reclutamiento). */
export const RECRUITMENT_VACANCIES_PATH = `${RECRUITMENT_HOME_PATH}/vacantes`
/** Laboratorio: espacio para probar ideas con datos de ejemplo; solo Desarrollador (lib/constants/roles). */
export const LAB_HOME_PATH = "/laboratorio"
/** Capacitación: rutas del menú y de sus permisos (lib/constants/roles), en un solo lugar. */
export const PLANTILLA_PATH = "/plantilla"
export const PLAN_ANUAL_PATH = "/plan-anual"
export const PROMOCIONES_PATH = "/promociones"
export const PROMOCIONES_REGLAS_PATH = `${PROMOCIONES_PATH}/reglas`
export const DNC_PATH = "/dnc"
export const CUMPLIMIENTO_PATH = "/cumplimiento"
export const CUMPLEANOS_PATH = "/cumpleanos"
export const EXAMENES_PATH = "/examenes"
export const FORMATOS_PATH = "/formatos"
export const PERFIL_PUESTO_PATH = "/perfil-puesto"
