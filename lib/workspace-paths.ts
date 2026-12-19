export const TRAINING_WORKSPACE_PATH = "/kanban"
export const SAFETY_HOME_PATH = "/ehs"
/** Espacio de Seguridad e Higiene: se registra en SAFETY_ROUTES (lib/constants/roles). */
export const OCCUPATIONAL_HEALTH_PATH = "/salud-ocupacional"
/** Captura de fotos en el recorrido (celular); se registra en SAFETY_ROUTES (lib/constants/roles). */
export const SAFETY_WALK_CAPTURE_PATH = "/recorrido"
/** Safe Walk abierto en Fotos del recorrido (la bandeja que se clasifica en la PC). */
export const SAFETY_INBOX_PATH = `${SAFETY_HOME_PATH}?seccion=fotos`
/** Reportes semanales en PDF de Seguridad e Higiene. */
export const SAFETY_REPORTS_PATH = "/ehs/reportes"
/** Espacio de Recursos Humanos: se registra en HR_ROUTES (lib/constants/roles). */
export const HR_HOME_PATH = "/rh"
export const HR_DASHBOARD_PATH = `${HR_HOME_PATH}/dashboard`
export const HR_EMPLOYEES_PATH = `${HR_HOME_PATH}/empleados`
export const HR_BIRTHDAYS_PATH = `${HR_HOME_PATH}/cumpleanos`
export const HR_LOCKERS_PATH = `${HR_HOME_PATH}/lockers`
export const HR_LOCKERS_COUNT_PATH = `${HR_LOCKERS_PATH}/conteo`
export const HR_RECRUITMENT_INDICATORS_PATH = `${HR_HOME_PATH}/indicadores-rys`
export const HR_DEPARTURE_REASONS_PATH = `${HR_HOME_PATH}/motivos-baja`
export const HR_DAILY_REPORT_PATH = `${HR_HOME_PATH}/reporte-diario`
export const HR_DAILY_REPORT_COMPARISON_PATH = `${HR_DAILY_REPORT_PATH}/comparativa`
export const HR_PAY_SCALE_PATH = `${HR_HOME_PATH}/tabulador`
export const HR_LEAVE_PATH = `${HR_HOME_PATH}/vacaciones`
/** Espacio de Reclutamiento: se registra en RECRUITMENT_ROUTES (lib/constants/roles). */
export const RECRUITMENT_HOME_PATH = "/reclutamiento"
/** Rutas de transporte: inicio del espacio de Reclutamiento. */
export const RECRUITMENT_TRANSPORT_PATH = `${RECRUITMENT_HOME_PATH}/rutas`
/** Tablero Kanban de Reclutamiento: vacantes asignadas, responsabilidades y actividades. */
export const RECRUITMENT_ACTIVITIES_PATH = `${RECRUITMENT_HOME_PATH}/actividades`
/** Candidatos en proceso y su contratación (Reclutamiento). */
export const RECRUITMENT_CANDIDATES_PATH = `${RECRUITMENT_HOME_PATH}/candidatos`
/** Perfil y onboarding ILUO 30-60-90 del equipo de Reclutamiento. */
export const RECRUITMENT_PROFILE_PATH = `${RECRUITMENT_HOME_PATH}/perfil`
/** Vacantes contra la plantilla autorizada (Reclutamiento). */
export const RECRUITMENT_VACANCIES_PATH = `${RECRUITMENT_HOME_PATH}/vacantes`
/** Capacitación: rutas del menú y de sus permisos (lib/constants/roles), en un solo lugar. */
export const PLANTILLA_PATH = "/plantilla"
export const PLAN_ANUAL_PATH = "/plan-anual"
export const PROMOCIONES_PATH = "/promociones"
export const PROMOCIONES_REGLAS_PATH = `${PROMOCIONES_PATH}/reglas`
export const DNC_PATH = "/dnc"
export const CUMPLIMIENTO_PATH = "/cumplimiento"
export const EXAMENES_PATH = "/examenes"
export const FORMATOS_PATH = "/formatos"
export const PERFIL_PUESTO_PATH = "/perfil-puesto"
